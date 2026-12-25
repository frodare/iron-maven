import Foundation
import SwiftUI

// Wire format documented by github.com/bemeek-io/go-traeger/blob/main/docs/api.md
struct GrillSample {
    let date:Date
    let pit:Double?
    let setpoint:Double?
    let unit:String
    let pellets:Int?
    var food:Double?
    var foodTarget:Double?
    func convert(_ value:Double?,to scale:String)->Double? {
        guard let value,["C","F"].contains(scale),["C","F"].contains(unit) else{return nil}
        if scale==unit {return value}
        return scale=="F" ? value*1.8+32 : (value-32)/1.8
    }
    static func parse(_ msg:JSON, now:Date)->GrillSample? {
        guard let s=msg["status"] as? JSON, s["connected"] as? Bool != false,
              s["system_status"] as? Int != 99 else{return nil}
        let features=msg["features"] as? JSON
        let settings=msg["settings"] as? JSON
        let scale=(s["units"] ?? settings?["units"]) as? Int
        let unit=scale==1 ? "F" : scale==0 ? "C":"?"
        let enabled=["pellet_sensor_connected","pellet_sensor_enabled"].allSatisfy{
            (features?[$0] as? NSNumber)?.boolValue != false
        }
        var date=now
        if let time=s["time"] as? NSNumber,time.doubleValue>0 {
            date=min(now,Date(timeIntervalSince1970:time.doubleValue/(time.doubleValue>1e12 ? 1000:1)))
        }
        func degrees(_ key:String)->Double? {
            guard let raw=s[key],let n=Double(String(describing:raw)),(-100...1000).contains(n),key != "set" || n>0 else{return nil}
            return n
        }
        let plugged=(s["probe_con"] as? NSNumber)?.boolValue == true
        let target=degrees("probe_set") ?? 0
        return GrillSample(date:date,pit:degrees("grill"),setpoint:degrees("set"),unit:unit,
                           pellets:enabled ? percent(s["pellet_level"]):nil,
                           food:plugged ? degrees("probe"):nil,foodTarget:plugged && target>0 ? target:nil)
    }
}

struct GrillStream {
    let thing:String
    var topic:String {"prod/thing/update/"+thing}
    var decoder=MQTT.Decoder()
    var subscribed=false
    mutating func process(_ bytes:Data, now:Date=Date(), sample:(GrillSample?)->Void)throws->[Data] {
        var replies=[Data]()
        for (kind,body) in try decoder.append(bytes) {
            switch kind>>4 {
            case 2:
                guard body==[0,0] else{throw Problem("WiFIRE rejected the connection.")}
                replies.append(MQTT.frame(0x82,[0,1]+MQTT.string(topic)+[1]))
            case 9:
                guard body.count==3,body.prefix(2)==[0,1],body[2]<=1 else{throw Problem("Grill subscription declined.")}
                subscribed=true
            case 3:
                guard body.count>=2 else{continue}
                let end=2+Int(body[0])*256+Int(body[1])
                let qos=(kind>>1)&3
                let start=end+(qos==1 ? 2:0)
                guard qos<=1,start<body.count else{continue}
                if qos==1 {replies.append(MQTT.frame(0x40,[body[end],body[end+1]]))}
                guard kind&1==0, String(decoding:body[2..<end],as:UTF8.self)==topic,
                      let msg=(try? JSONSerialization.jsonObject(with:Data(body[start...]))) as? JSON,
                      (msg["thingName"] as? String ?? thing)==thing,msg["status"] is JSON else{continue}
                sample(GrillSample.parse(msg,now:now))
            default: break
            }
        }
        return replies
    }
}

struct GrillDevice:Identifiable {
    let id:String
    let name:String
}
@MainActor final class WiFire:ObservableObject {
    @Published var devices=[GrillDevice]()
    @Published var state="Connect Traeger"
    @Published var latest:GrillSample?
    @Published var busy=false
    @Published var selection:GrillDevice?
    var points=[GrillSample]()
    private var token=""
    private var worker:Task<Void,Never>?
    private var socket:URLSessionWebSocketTask?
    private let session:URLSession={
        let config=URLSessionConfiguration.ephemeral
        config.urlCache=nil
        config.httpCookieStorage=nil
        config.urlCredentialStorage=nil
        config.timeoutIntervalForRequest=40
        return URLSession(configuration:config,delegate:NoRedirect(),delegateQueue:nil)
    }()
    enum Endpoint:String {case login="/tokens",devices="/users/self",mqtt="/mqtt-connections"}
    private func api(_ endpoint:Endpoint,body:[String:String]?=nil) async throws ->JSON {
        let host=endpoint == .login ? "auth-api":"mobile-iot-api"
        var req=URLRequest(url:URL(string:"https://"+host+".iot.traegergrills.io"+endpoint.rawValue)!)
        req.setValue("application/json",forHTTPHeaderField:"Content-Type")
        req.setValue("Traeger/11 CFNetwork/1209 Darwin/20.2.0",forHTTPHeaderField:"User-Agent")
        if endpoint != .login {req.setValue(token,forHTTPHeaderField:"Authorization")}
        if let body {req.httpMethod="POST";req.httpBody=try JSONSerialization.data(withJSONObject:body)}
        let (bytes,response)=try await session.data(for:req)
        try Task.checkCancellation()
        let code=(response as? HTTPURLResponse)?.statusCode ?? 0
        if code==401 || code==403 {throw Problem("Traeger authorization declined. Sign in again.")}
        guard (200..<300).contains(code),let json=try JSONSerialization.jsonObject(with:bytes) as? JSON else{
            throw Problem("WiFIRE unavailable (HTTP \(code)).")
        }
        return json
    }
    func close(){
        worker?.cancel()
        worker=nil
        socket?.cancel(with:.goingAway,reason:nil)
        socket=nil
        token=""
        state="Connect Traeger"
        busy=false
        selection=nil
        devices=[]
        latest=nil
        points=[]
    }
    func login(_ email:String,_ password:String,success:(()->Void)?=nil){
        close()
        busy=true
        state="Signing in to Traeger…"
        worker=Task {
            do {
                let result=try await api(.login,body:["username":email.trimmingCharacters(in:.whitespacesAndNewlines),"password":password])
                guard let id=result["idToken"] as? String,!id.isEmpty else{throw Problem("Traeger returned no session.")}
                token=id
                let profile=try await api(.devices)
                let items=(profile["things"] as? [JSON] ?? []).compactMap{ obj -> GrillDevice? in
                    guard let name=obj["thingName"] as? String,!name.isEmpty,!name.contains(where:{"/+#".contains($0)}) else{return nil}
                    return GrillDevice(id:name,name:obj["friendlyName"] as? String ?? "Ironwood 885")
                }
                guard !items.isEmpty else {throw Problem("No grills linked to this Traeger account.")}
                try Task.checkCancellation()
                devices=items
                success?()
                busy=false
                state="Choose your grill"
                worker=nil
                if items.count==1 {connect(items[0])}
            } catch {
                guard !Task.isCancelled else{return}
                token=""
                busy=false
                state=(error as? Problem)?.localizedDescription ?? "WiFIRE sign-in failed. Check your connection."
                worker=nil
            }
        }
    }
    func connect(_ device:GrillDevice){
        worker?.cancel()
        socket?.cancel(with:.goingAway,reason:nil)
        if selection?.id != device.id {points=[]}
        selection=device
        latest=nil
        worker=Task {
            var delay=5
            while !Task.isCancelled {
                state="Connecting to WiFIRE…"
                do {
                    let info=try await api(.mqtt,body:[:])
                    guard let text=info["signedUrl"] as? String,let url=URL(string:text),
                          url.scheme=="wss",url.host?.hasSuffix(".amazonaws.com")==true,url.path=="/mqtt",
                          url.user==nil,url.password==nil,url.port==nil || url.port==443 else{throw Problem("Unexpected WiFIRE connection address.")}
                    let ws=session.webSocketTask(with:url,protocols:["mqtt"])
                    socket=ws
                    ws.resume()
                    try await stream(ws,device:device,ttl:info["expirationSeconds"] as? Int ?? 3600)
                } catch {
                    guard !Task.isCancelled else{return}
                    socket?.cancel(with:.goingAway,reason:nil)
                    latest=nil
                    if let issue=error as? Problem {state=issue.localizedDescription;return}
                    state="WiFIRE disconnected · retry in \(delay)s"
                    try? await Task.sleep(for:.seconds(delay))
                    delay=min(90,delay*2)
                }
            }
        }
    }
    private func stream(_ ws:URLSessionWebSocketTask,device:GrillDevice,ttl:Int) async throws {
        let renew=Date().addingTimeInterval(Double(max(30,min(ttl,3600)-60)))
        var last=Date()
        let timer=Task {
            while !Task.isCancelled {
                try await Task.sleep(for:.seconds(15))
                if Date()>=renew || Date().timeIntervalSince(last)>45 {
                    ws.cancel(with:.goingAway,reason:nil)
                    return
                }
                try await ws.send(.data(Data([192,0])))
            }
        }
        defer {timer.cancel()}
        var stream=GrillStream(thing:device.id)
        try await ws.send(.data(MQTT.connect(UUID().uuidString.lowercased())))
        while !Task.isCancelled {
            let message=try await ws.receive()
            try Task.checkCancellation()
            last=Date()
            guard case .data(let bytes)=message else{continue}
            let before=stream.subscribed
            let replies=try stream.process(bytes){r in
                guard let r else {latest=nil;state="Grill offline";return}
                if let previous=points.last, r.date<=previous.date {return}
                points.append(r)
                if points.count>10000 {points.removeFirst(500)}
                latest=r
                state="WiFIRE connected"
            }
            if stream.subscribed && !before && latest==nil {state="Waiting for grill report"}
            for reply in replies {try await ws.send(.data(reply))}
        }
    }
    func demo(_ now:Date) {
        close()
        selection=GrillDevice(id:"demo",name:"Ironwood 885")
        for i in 0...90 {
            let x=Double(i)
            let setpoint=Double(i<48 ? 225:250)
            let temp=225+7*sin(x/3)+max(0,min(25,(x-48)*2))
            points.append(GrillSample(date:now.addingTimeInterval((x-90)*30),pit:temp,setpoint:setpoint,unit:"F",pellets:84-i/5))
        }
        latest=points.last
        state="Simulated"
    }
}
