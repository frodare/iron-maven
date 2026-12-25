import Foundation
@main enum GrillChecks {
    static func main() throws {
        let now=Date()
        var stream=GrillStream(thing:"test885")
        var history=[GrillSample]()
        func append(_ bytes:Data)throws->[Data] {
            try stream.process(bytes,now:now){ if let r=$0 {history.append(r)} }
        }
        let first=try append(Data([32,2,0,0]))
        precondition(first == [MQTT.frame(130,[0,1]+MQTT.string("prod/thing/update/test885")+[1])])
        _=try append(Data([144,3,0,1,1]))
        precondition(stream.subscribed)
        func report(_ id:String,_ level:Int,_ enabled:Int,_ target:Int) throws ->Data {
            let obj:JSON=["thingName":id,"status":["grill":212,"set":target,"units":1,"pellet_level":level,"connected":true] as JSON,"features":["pellet_sensor_connected":enabled]]
            return MQTT.frame(50,MQTT.string("prod/thing/update/"+id)+[0,8]+Array(try JSONSerialization.data(withJSONObject:obj)))
        }
        let one=try report("test885",0,1,225)
        _=try append(one.prefix(3))
        let ack=try append(one.dropFirst(3))
        precondition(ack==[Data([64,2,0,8])])
        _=try append(report("test885",65,1,250)+report("test885",100,0,250)+report("other",100,1,250))
        precondition(history.count==3 && history[0].pellets==0 && history[1].pellets==65 && history[2].pellets==nil)
        precondition(history[0].convert(history[0].pit,to:"C")==100)
        let offline=GrillSample.parse(["status":["connected":false]],now:now)
        precondition(offline==nil)
        let c=GrillSample.parse(["status":["units":0,"grill":100,"set":120]],now:now)!
        precondition(c.convert(c.pit,to:"F")==212 && c.pellets==nil)
        for con in [0,1] {
            let sample=GrillSample.parse(["status":["probe_con":con,"probe":145,"probe_set":165,"units":1]],now:now)!
            precondition(sample.food == (con==1 ? 145:nil) && sample.foodTarget == (con==1 ? 165:nil))
        }
        var h=History()
        h.record(Reading(internalTemp:153,ambient:nil,received:now))
        let plot=CookPlot(histories:[1:h,2:h],samples:history,unit:"F").traces()
        precondition(Set(plot.map(\.name))==Set(["Grill","Setpoint","Probe 1","Probe 2"]))
        precondition(plot.filter{$0.name=="Setpoint"}.map(\.value)==[225,250,250])
        print("PASS · WiFIRE subscription, fragmented messages, QoS acknowledgments, grill selection, pellets, units, offline and four chart traces")
    }
}
