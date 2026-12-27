import Foundation

@main enum Checks {
    static func main() throws {
        let account=Account(region:"US",serial:"0011223344556677",token:"fake")
        let request=try account.request()
        precondition(request.url?.path=="/app/mqtt/cert/apply" && request.httpBody==nil)
        let fields=request.allHTTPHeaderFields!
        let params=["x-appId","x-appVersion","x-deviceSn","x-lang","x-nonce","x-region","x-timestamp","x-token"].map { key in
            key+"="+request.value(forHTTPHeaderField:key)!
        }.joined(separator:";")
        precondition(fields.count>=9 && request.value(forHTTPHeaderField:"x-sign")==md5("bcd4596f1bb8419a92669c8017bf25e8|"+params))
        let user="app/user/1/sub",device="device/WT02/1/pub"
        var session=Subscriber(client:"sample",users:[user])
        let conn=MQTT.connect("sample")
        precondition(conn==Data([16,18,0,4,77,81,84,84,4,2,0,30,0,6]+Array("sample".utf8)))
        func publish(_ topic:String,_ message:JSON,retained:Bool=false)throws->Data {
            MQTT.frame(retained ? 49:48,MQTT.string(topic)+Array(try JSONSerialization.data(withJSONObject:message)))
        }
        func receive(_ data:Data)throws->[Data] {try session.receive(data)}
        let first=try receive(Data([32,2,0,0]))
        precondition(first==[MQTT.subscribe(user,id:1)])
        let snapshot:JSON=["cmdType":"user:device:list","cmdData":["devices":[["subTopics":["device/WT11/2/pub","device/WT02/+/pub",device]]]]]
        let second=try receive(Data([144,3,0,1,0])+publish(user,snapshot))
        precondition(second==[MQTT.subscribe(device,id:2)])
        let now=Date()
        let p1:JSON=["probeColor":"probe1","curTemperature":1652,"curAmbientTemperature":2250,"areaTemperature":[1652,1660,1670,1680,1690],"batteryValue":81,
            "setParams":[["setTemperature":1800]],"curCookSec":612,"curRemainedSec":420,"cooking":true,"cookingState":"cooking"]
        let p2:JSON=["probeColor":"probe2","curTemperature":1798,"curAmbientTemperature":2460]
        func report(_ probes:[JSON],age:Double=0,retained:Bool=false)throws->Data{
            try publish(device,["cmdType":"WT02:status:report","serverTime":now.addingTimeInterval(-age).timeIntervalSince1970*1000,"cmdData":["probes":probes,"batteryValue":76,"wifiRssi":-51]],retained:retained)
        }
        for b in try report([p2,p1]) {
            let reply=try receive(Data([b]))
            precondition(reply.isEmpty)
        }
        precondition(session.readings[1]?.internalTemp==165.2 && session.readings[2]?.internalTemp==179.8)
        precondition(session.readings[1]?.ambient==225 && session.readings[2]?.ambient==246)
        let r=session.readings[1]!
        precondition(r.sensors.count==5 && r.sensors.last! == 169 && r.battery==81)
        precondition(r.target==180 && r.elapsed==612 && r.remaining==420)
        precondition(session.baseBattery==76 && session.wifi == -51)
        precondition(History().forecast(r)?.0==r.received.addingTimeInterval(420))
        var history=History()
        for i in 0...10 {
            let v=Reading(internalTemp:100+Double(i),ambient:nil,received:now.addingTimeInterval(Double(i*30)),target:120,active:true)
            history.record(v)
        }
        let finish=history.forecast(history.points.last!)!
        precondition(abs(finish.0.timeIntervalSince(now)-600)<1 && finish.1=="Trend")
        history.record(Reading(internalTemp:110,ambient:nil,received:now.addingTimeInterval(420),target:120,active:true))
        precondition(history.forecast(history.points.last!)==nil)
        history.record(Reading(internalTemp:120,ambient:nil,received:now.addingTimeInterval(430),target:120,cook:"new",active:true))
        precondition(history.points.count==1)
        for i in 0...History.maximumSamples {
            history.record(Reading(internalTemp:100,ambient:nil,received:now.addingTimeInterval(Double(i+431)),cook:"bounded",active:false))
        }
        precondition(history.points.count<=History.maximumSamples)
        print("Dashboard metrics, device ETA, fallback, gap suppression and cook reset passed")
        print("Two-probe test passed · 165.2 / 179.8 · ambient 225 / 246")
        _=try receive(report([p1,["probeColor":"probe2","cookingState":"charged"]])+Data([208,0]))
        precondition(session.readings[1] != nil && session.readings[2]==nil)
        _=try receive(report([p1,p2],retained:true))
        precondition(session.readings.count==1)
        _=try receive(report([p1,p2],age:80))
        precondition(session.readings[2]?.fresh(now)==false)
        _=try receive(report([]))
        precondition(session.readings.isEmpty)
        do{_=try receive(Data([144,3,0,2,128]));fatalError("Access denied was ignored")}catch is Problem{}
        print("Account request, MQTT framing, routing, subscription denial, docked, retained and stale tests passed")
    }
}
