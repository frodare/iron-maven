import Foundation
import CryptoKit

typealias JSON = [String:Any]
struct Problem: LocalizedError {
    var errorDescription: String?
    init(_ text:String) { errorDescription = text }
}
func md5(_ input:Data) -> String {
    Insecure.MD5.hash(data:input).map { String(format:"%02x",$0) }.joined()
}
func md5(_ input:String) -> String { md5(Data(input.utf8)) }

// Same account protocol as cloud.js. Only these two operations are available.
struct Account {
    var region:String
    var serial = String(UUID().uuidString.replacingOccurrences(of:"-",with:"").lowercased().prefix(16))
    var token = "none"
    var eu:Bool { !["US","CA","AU","NZ"].contains(region) }
    var domain:String { eu ? "thermomaven.de" : "thermomaven.com" }
    var broker:String { "a2ubmaqm3a642j-ats.iot." + (eu ? "eu-central-1" : "us-west-2") + ".amazonaws.com" }
    func request(login:[String:String]? = nil) throws -> URLRequest {
        let path = login == nil ? "mqtt/cert/apply" : "account/login"
        var r = URLRequest(url:URL(string:"https://api.iot.\(domain)/app/\(path)")!)
        r.httpMethod = "POST"
        var h = ["x-appId":"ap4060eff28137181bd","x-appVersion":"1804","x-deviceSn":serial,
                 "x-lang":"en_US","x-nonce":UUID().uuidString.replacingOccurrences(of:"-",with:"").lowercased(),
                 "x-region":region,"x-timestamp":String(Int(Date().timeIntervalSince1970*1000)),"x-token":token]
        let params = h.keys.sorted().map { $0+"="+h[$0]! }.joined(separator:";")
        var signature = "bcd4596f1bb8419a92669c8017bf25e8|"+params
        if let login {
            let content = try JSONSerialization.data(withJSONObject:login, options:[.sortedKeys,.withoutEscapingSlashes])
            r.httpBody = content
            signature += "|" + String(decoding:content,as:UTF8.self)
        }
        h["x-sign"] = md5(signature)
        h["Content-Type"] = "application/json"
        r.allHTTPHeaderFields = h
        return r
    }
}

// Minimal MQTT 3.1.1 subscriber. No outbound PUBLISH implementation.
enum MQTT {
    static func string(_ value:String) -> [UInt8] {
        let bytes = Array(value.utf8.prefix(65535))
        return [UInt8(bytes.count >> 8),UInt8(bytes.count & 255)] + bytes
    }
    static func frame(_ type:UInt8,_ body:[UInt8]) -> Data {
        var n=body.count, bytes=[type]
        repeat {
            let digit = UInt8(n%128)
            n /= 128
            bytes.append(n>0 ? digit|128 : digit)
        } while n>0
        return Data(bytes+body)
    }
    static func connect(_ client:String) -> Data {
        frame(0x10,string("MQTT")+[4,2,0,30]+string(client))
    }
    static func subscribe(_ topic:String,id:UInt16) -> Data {
        frame(0x82,[UInt8(id>>8),UInt8(id&255)]+string(topic)+[0])
    }
    struct Decoder {
        var bytes=[UInt8]()
        mutating func append(_ data:Data) throws -> [(UInt8,[UInt8])] {
            bytes.append(contentsOf:data)
            var frames=[(UInt8,[UInt8])]()
            while bytes.count>=2 {
                var n=0, pos=1
                repeat {
                    guard pos<=4 else {throw Problem("Invalid MQTT packet length.")}
                    if pos>=bytes.count {return frames}
                    n |= Int(bytes[pos]&127) << ((pos-1)*7)
                    pos+=1
                } while bytes[pos-1]&128 != 0
                guard n<=1_048_576 else {throw Problem("Oversized MQTT packet.")}
                guard bytes.count>=pos+n else {return frames}
                frames.append((bytes[0],Array(bytes[pos..<(pos+n)])))
                bytes.removeFirst(pos+n)
            }
            return frames
        }
    }
}

struct Reading {
    let internalTemp:Double
    let ambient:Double?
    let received:Date
    var sensors:[Double?]=[]
    var target:Double?
    var elapsed:Int?
    var remaining:Int?
    var cook:String?
    var active=false
    var battery:Int?
    func fresh(_ now:Date)->Bool { (0..<35).contains(now.timeIntervalSince(received)) }
}
func temperatures(_ message:JSON,now:Date) -> [Int:Reading] {
    guard let data=message["cmdData"] as? JSON, data["globalStatus"] as? String != "offline",
          let probes=data["probes"] as? [JSON] else {return [:]}
    var received=now
    if let ms=message["serverTime"] as? NSNumber, ms.doubleValue>1e12 {
        received=min(now,Date(timeIntervalSince1970:ms.doubleValue/1000))
    } else if let sec=message["serverTimeSecond"] as? NSNumber, sec.doubleValue>0 {
        received=min(now,Date(timeIntervalSince1970:sec.doubleValue))
    }
    func temp(_ raw:Any?) -> Double? {
        guard let raw, let number=Double(String(describing:raw)), (-1000...8500).contains(number) else {return nil}
        return number/10
    }
    var result=[Int:Reading]()
    for p in probes {
        guard let color=p["probeColor"] as? String, ["probe1","probe2"].contains(color),
              let i=Int(color.suffix(1)),let t=temp(p["curTemperature"]),
              !["charged","removed","charging","offline"].contains(p["cookingState"] as? String ?? ""),
              p["online"] as? Bool != false else {continue}
        func seconds(_ key:String)->Int? {
            guard let value=p[key],let n=Int(String(describing:value)),(0...31536000).contains(n) else{return nil}
            return n
        }
        let params=(p["setParams"] as? [JSON])?.first ?? (p["setParams"] as? JSON)
        var r=Reading(internalTemp:t,ambient:temp(p["curAmbientTemperature"] ?? p["ambientTemperature"] ?? p["envTemperature"]),received:received)
        r.sensors=(p["areaTemperature"] as? [Any] ?? []).prefix(5).map(temp)
        if let goal=temp(params?["setTemperature"] ?? p["setTemperature"]),goal>0 {r.target=goal}
        r.active=p["cooking"] as? Bool ?? (p["cookingState"] as? String=="cooking")
        r.elapsed=seconds("curCookSec")
        r.remaining=seconds("curRemainedSec").flatMap{$0>0 ? $0:nil}
        r.battery=percent(p["batteryValue"])
        r.cook=p["cookUuid"] as? String
        result[i]=r
    }
    return result
}

func percent(_ value:Any?)->Int? {
    guard let value, let v=Int(String(describing:value)),(0...100).contains(v) else{return nil}
    return v
}
struct Subscriber {
    let client:String
    let users:[String]
    var subscriptions=Set<String>()
    var selected:String?
    var decoder=MQTT.Decoder()
    var status="Connecting to MQTT…"
    var readings=[Int:Reading]()
    var baseBattery:Int?
    var wifi:Int?
    var reports=0
    var connected=false
    mutating func receive(_ data:Data,now:Date=Date()) throws -> [Data] {
        var outbound=[Data]()
        for (command,payload) in try decoder.append(data) {
            var topics=[String]()
            switch command >> 4 {
            case 2:
                guard payload == [0,0] else {throw Problem("MQTT connection rejected. Sign in again.")}
                connected=true
                topics=users.filter{$0.range(of:"^app/user/[^/+#]+/sub$",options:.regularExpression) != nil}
                guard !topics.isEmpty else {throw Problem("Account returned no user subscription.")}
                status="Connected · waiting for device list"
            case 9:
                guard payload.count>=3, !payload.dropFirst(2).contains(128) else {throw Problem("Subscription declined. Check account access.")}
            case 3:
                guard payload.count>2,command&6 == 0 else {continue}
                let end=2+Int(payload[0])*256+Int(payload[1])
                guard end<payload.count else {continue}
                let topic=String(decoding:payload[2..<end],as:UTF8.self)
                guard subscriptions.contains(topic),
                      let msg=(try? JSONSerialization.jsonObject(with:Data(payload[end...]))) as? JSON else {continue}
                let type=msg["cmdType"] as? String ?? ""
                if users.contains(topic),type=="user:device:list" {
                    func collect(_ obj:Any) -> [String] {
                        if let items=obj as? [Any] {return items.flatMap(collect)}
                        guard let map=obj as? JSON else {return []}
                        return (map["subTopics"] as? [String] ?? []) + map.values.flatMap(collect)
                    }
                    let matches=collect(msg["cmdData"] ?? []).filter{
                        $0.range(of:"^device/WT02/[^/+#]+/pub$",options:[.regularExpression,.caseInsensitive]) != nil
                    }
                    if selected==nil {selected=matches.first}
                    if let selected {topics=[selected]; status="P2 found · waiting for probe report"}
                    else {status="Device list received · no P2 topic found"}
                } else if topic==selected && type.lowercased().hasSuffix(":status:report") && command&1==0 {
                    reports+=1
                    let state=msg["cmdData"] as? JSON
                    baseBattery=percent(state?["batteryValue"])
                    wifi=state?["wifiRssi"] as? Int
                    readings=temperatures(msg,now:now)
                    status=readings.isEmpty ? "P2 report received · no active readings" : "P2 connected · report \(reports)"
                }
            default: break
            }
            for topic in topics where subscriptions.insert(topic).inserted {
                outbound.append(MQTT.subscribe(topic,id:UInt16(subscriptions.count)))
            }
        }
        return outbound
    }
}

struct History {
    // Keep enough data for a long cook while bounding memory and chart work.
    static let maximumSamples = 4_320 // 36 hours at the expected 30 second report rate
    var points=[Reading]()
    mutating func record(_ r:Reading) {
        if let last=points.last {
            guard r.received>last.received else{return}
            if (last.cook != r.cook && r.cook != nil) || (r.active && !last.active)
                || (r.elapsed ?? Int.max) < (last.elapsed ?? 0)-5 {
                points.removeAll()
            }
        }
        points.append(r)
        if points.count>Self.maximumSamples {points.removeFirst(Self.maximumSamples/10)}
    }
    func forecast(_ r:Reading)->(Date,String)? {
        guard r.active else{return nil}
        if let target=r.target,r.internalTemp>=target {return nil}
        if let seconds=r.remaining {return (r.received.addingTimeInterval(Double(seconds)),"P2")}
        guard let target=r.target else{return nil}
        let recent=Array(points.reversed().prefix{r.received.timeIntervalSince($0.received)<=600})
        guard recent.count>=6, let first=recent.last,
              r.received.timeIntervalSince(first.received)>=180,
              zip(recent,recent.dropFirst()).allSatisfy({$0.received.timeIntervalSince($1.received)<60}) else{return nil}
        let mid=recent[recent.count/2]
        let early=(mid.internalTemp-first.internalTemp)/mid.received.timeIntervalSince(first.received)
        let late=(r.internalTemp-mid.internalTemp)/r.received.timeIntervalSince(mid.received)
        guard early>0,late>0,late/early>0.25,late/early<4,r.internalTemp-first.internalTemp>=0.5 else{return nil}
        let seconds=(target-r.internalTemp)/(0.7*late+0.3*early)
        guard seconds>0,seconds<86400 else{return nil}
        return (r.received.addingTimeInterval(seconds),"Trend")
    }
}
