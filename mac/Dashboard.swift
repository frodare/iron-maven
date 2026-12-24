import SwiftUI
import Charts

func degrees(_ n:Double?)->String {n.map{String(format:"%.1f°",$0)} ?? "—"}
func battery(_ n:Int?)->String {n.map{"\($0)%"} ?? "—"}
func duration(_ seconds:Int)->String {String(format:"%d:%02d:%02d",seconds/3600,seconds/60%60,seconds%60)}
let palette:[Color]=[.mint,.orange,.cyan,.pink,.yellow]
struct PlotPoint:Identifiable {
    let id:Int
    let date:Date
    let value:Double
    let name:String
    let section:Int
    let color:Color
}
extension History {
    func plot(mode:Int,color:Color)->[PlotPoint] {
        let step=max(1,points.count/400)
        var result=[PlotPoint]()
        var section=0
        for (i,p) in points.enumerated(){
            if i>0 && p.received.timeIntervalSince(points[i-1].received)>35 {section+=1}
            if i%step != 0 && i != points.count-1 {continue}
            func add(_ v:Double?,_ name:String,_ tint:Color) {
                if let v {result.append(PlotPoint(id:result.count,date:p.received,value:v,name:name,section:section,color:tint))}
            }
            if mode==1 {
                for (j,x) in p.sensors.enumerated(){add(x,"S\(j+1)",palette[j%5])}
            } else {
                add(p.internalTemp,"Food",color)
                if mode==2 {add(p.ambient,"Ambient",.cyan)}
            }
        }
        return result
    }
}
struct TrendChart:View {
    let history:History
    let mode:Int
    let color:Color
    let target:Double?
    var body:some View {
        let values=history.plot(mode:mode,color:color)
        let range=values.map(\.value)+(mode==0 ? [target].compactMap{$0} : [])
        let low=(range.min() ?? 0)-2
        let high=(range.max() ?? 1)+2
        if history.points.count<2 || values.isEmpty {
            Text("Waiting for temperature history").foregroundStyle(.secondary).frame(maxWidth:.infinity,maxHeight:.infinity)
        } else {
            Chart {
                ForEach(values){ v in
                    LineMark(x:.value("Time",v.date),y:.value("Temperature",v.value),series:.value("Trace",v.name+String(v.section)))
                        .foregroundStyle(v.color).lineStyle(StrokeStyle(lineWidth:mode==1 ? 1.6:2.4))
                }
                if mode==0, let target {
                    RuleMark(y:.value("Target",target)).foregroundStyle(.white.opacity(0.55)).lineStyle(StrokeStyle(lineWidth:1,dash:[5,5]))
                }
            }.chartYScale(domain:low...high)
             .chartXAxis {AxisMarks(values:.automatic(desiredCount:4)){_ in AxisValueLabel(format:.dateTime.hour().minute())}}
             .chartYAxis {AxisMarks(position:.leading,values:.automatic(desiredCount:4)){_ in AxisGridLine();AxisValueLabel()}}
        }
    }
}
struct ProbePanel:View {
    let index:Int
    let reading:Reading?
    let history:History
    let time:Date
    let unit:String
    let mode:Int
    var color:Color {index==1 ? .mint:.orange}
    func metric(_ title:String,_ value:String)->some View {
        VStack(alignment:.leading,spacing:5){
            Text(title).font(.callout).foregroundStyle(.secondary)
            Text(value).font(.system(size:21,weight:.medium,design:.rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
    var body:some View {
        let r=reading?.fresh(time)==true ? reading:nil
        let age=r.map{max(0,Int(time.timeIntervalSince($0.received)))} ?? 0
        let eta=r.flatMap{history.forecast($0)}
        let reached=r.map{$0.internalTemp >= ($0.target ?? .infinity)} ?? false
        let elapsed=r?.elapsed.map{duration($0+((r?.active==true) ? age:0))} ?? "—"
        VStack(alignment:.leading,spacing:mode==3 ? 9:16){
            HStack {
                Text("PROBE \(index)").font(.headline).tracking(2).foregroundStyle(color)
                Spacer()
                Text(r != nil ? "\(age)s ago" : reading==nil ? "Waiting":"Stale")
                Label(battery(r?.battery),systemImage:"battery.75percent").labelStyle(.titleAndIcon)
            }.foregroundStyle(.secondary)
            HStack(spacing:16){
                Text(r==nil ? "—":degrees(r?.internalTemp)+unit)
                    .font(.system(size:mode==3 ? 60:78,weight:.semibold,design:.rounded)).monospacedDigit().minimumScaleFactor(0.45).lineLimit(1)
                    .frame(maxWidth:.infinity,alignment:.leading)
                VStack(alignment:.leading,spacing:3) {
                    Text("Ambient").foregroundStyle(.secondary)
                    Text(degrees(r?.ambient)).font(.title2.bold()).foregroundStyle(mode==2 ? Color.cyan:.primary)
                }
            }
            HStack(spacing:6) {
                ForEach(0..<max(1,r?.sensors.count ?? 0),id:\.self){j in
                    if let sensors=r?.sensors, !sensors.isEmpty {
                        VStack(spacing:5){
                            Text("S\(j+1)").font(.caption.bold()).foregroundStyle(mode==1 ? palette[j%5]:color)
                            Text(degrees(sensors[j])).font(.system(size:16,weight:.medium,design:.rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
                        }.frame(maxWidth:.infinity).padding(.vertical,9).background(.white.opacity(0.055),in:RoundedRectangle(cornerRadius:9))
                    } else {Text("No individual sensor values").foregroundStyle(.secondary).frame(height:52)}
                }
            }
            Divider()
            HStack(spacing:8) {
                metric("Target",degrees(r?.target))
                metric("Elapsed",elapsed)
                metric(eta.map{"Finish · "+$0.1} ?? "Finish",reached ? "At target" : eta.map{$0.0>time ? $0.0.formatted(date:.omitted,time:.shortened):"Updating"} ?? "—")
            }
            if mode != 3 {TrendChart(history:history,mode:mode,color:color,target:r?.target).frame(minHeight:140,maxHeight:.infinity)}
        }.padding(22).background(color.opacity(0.065),in:RoundedRectangle(cornerRadius:20))
    }
}

extension Monitor {
    func demo(_ now:Date){
        signOut()
        signedIn=true
        unit="F"
        status="Simulated cook · paused"
        baseBattery=82
        wifi = -53
        for index in 1...2 {
            for n in 0...90 {
                let x=Double(n)
                let temp=52+(index==1 ? 105.0:120.0)*(1-exp(-x/50))+sin(x/8)*0.7
                let air=227+6*sin(x/4)+Double(index)*3
                let date=now.addingTimeInterval((x-90)*30)
                var reading=Reading(internalTemp:temp,ambient:air,received:date)
                reading.target=index==1 ? 165:175
                reading.active=true
                reading.elapsed=n*30
                reading.remaining=index==1 ? 1680:nil
                reading.battery=index==1 ? 88:74
                reading.sensors=[temp+1.5,temp,temp+2.7,temp+4.3,temp+6.1]
                histories[index,default:History()].record(reading)
                readings[index]=reading
            }
        }
    }
}
