import SwiftUI
import Charts

struct GrillLogin:View {
    @ObservedObject var grill:WiFire
    @ObservedObject var form:FormState
    var body:some View {
        VStack(alignment:.leading,spacing:16){
            Text("Traeger WiFIRE").font(.title.bold())
            if grill.devices.isEmpty, form.usesStubServices {
                Button("Find simulated grills"){grill.login("","")}
                    .disabled(grill.busy).keyboardShortcut(.defaultAction)
            } else if grill.devices.isEmpty {
                #if SWEEP
                Text("Connect the Ironwood 885 for read-only monitoring.")
                Toggle("Remember Traeger in macOS Keychain",isOn:$form.rememberGrill)
                #else
                Text("Sign in directly to Traeger to read your Ironwood 885. Your session stays in memory. This unofficial connection sends no grill commands.").fixedSize(horizontal:false,vertical:true)
                #endif
                TextField("Traeger email",text:$form.grillEmail)
                SecureField("Traeger password",text:$form.grillPassword)
                Button("Connect grill"){
                    #if SWEEP
                    form.startGrill(grill,SweepLogin(email:form.grillEmail,password:form.grillPassword,region:""))
                    #else
                    grill.login(form.grillEmail,form.grillPassword)
                    #endif
                    form.grillPassword=""
                    form.grillEmail=""
                }.disabled(grill.busy || form.grillEmail.isEmpty || form.grillPassword.isEmpty).keyboardShortcut(.defaultAction)
            } else {
                ForEach(grill.devices){device in
                    Button(device.name){grill.connect(device);form.mode=3;form.showGrill=false}
                }
                #if SWEEP
                Button(form.usesStubServices ? "Disconnect simulated grill" : "Sign out and forget Traeger"){
                    grill.close()
                    form.save(nil,for:.grill)
                }
                #else
                Button("Sign out of Traeger"){grill.close()}
                #endif
            }
            HStack {
                Text(grill.state).foregroundStyle(.secondary)
                Spacer()
                Button("Close"){form.showGrill=false}.keyboardShortcut(.cancelAction)
            }
        }.padding(26).frame(width:450).textFieldStyle(.roundedBorder).controlSize(.large)
         .onDisappear{form.grillPassword="";form.grillEmail=""}
         .onChange(of:grill.selection?.id){_,id in if id != nil {form.mode=3;form.showGrill=false}}
    }
}
struct PitHeader:View {
    let grill:WiFire
    let now:Date
    let unit:String
    let demo:Bool
    let manage:()->Void
    var body:some View {
        let old=grill.latest.map{now.timeIntervalSince($0.date)>120} ?? false
        let sample=old ? nil:grill.latest
        let scale=["F","C"].contains(unit) ? unit : (sample?.unit ?? "?")
        HStack(spacing:20){
            VStack(alignment:.leading,spacing:3) {
                Label(grill.selection?.name ?? "Ironwood 885",systemImage:"flame.fill").font(.headline).lineLimit(1)
                Text(old ? "Stale · no recent report":grill.state).font(.caption).foregroundStyle(.secondary).lineLimit(2)
            }.frame(maxWidth:.infinity,alignment:.leading)
            HStack(spacing:6){
                Text("Grill")
                Text(degrees(sample?.convert(sample?.pit,to:scale))+(sample?.pit != nil ? scale:"")).foregroundStyle(.cyan)
            }
            HStack(spacing:6){
                Text("Setpoint")
                Text(degrees(sample?.convert(sample?.setpoint,to:scale))).foregroundStyle(.yellow)
            }
            HStack(spacing:6){
                Text("Pellets")
                Text(battery(sample?.pellets))
                if let n=sample?.pellets {
                    ZStack(alignment:.leading){
                        Capsule().fill(.white.opacity(0.15)).frame(width:64,height:7)
                        Capsule().fill(n<20 ? Color.orange:.mint).frame(width:64*CGFloat(n)/100,height:7)
                    }
                }
            }
            if !demo {Button(grill.selection==nil ? "Connect Traeger":"Manage",action:manage).font(.body)}
        }.font(.title3.monospacedDigit()).padding(.horizontal,16).padding(.vertical,11)
         .background(.white.opacity(0.055),in:RoundedRectangle(cornerRadius:14))
    }
}

struct CookPlot:View {
    let histories:[Int:History]
    let samples:[GrillSample]
    let unit:String
    func traces()->[PlotPoint] {
        var output=[PlotPoint]()
        func add(_ d:Date,_ value:Double?,_ name:String,_ color:Color,_ section:Int){
            guard let value else{return}
            output.append(PlotPoint(id:output.count,date:d,value:value,name:name,section:section,color:color))
        }
        for i in 1...2 {
            for p in histories[i]?.plot(mode:0,color:i==1 ? .mint:.orange) ?? []{
                add(p.date,p.value,"Probe \(i)",p.color,p.section)
            }
        }
        var gap=0,setGap=0
        let step=max(1,samples.count/500)
        for (i,s) in samples.enumerated(){
            let previous=i>0 ? samples[i-1]:nil
            let split=previous.map{s.date.timeIntervalSince($0.date)>120} ?? false
            if split || s.pit==nil {gap+=1}
            if split || s.setpoint==nil {setGap+=1}
            let change=previous?.setpoint != s.setpoint
            if i%step != 0 && i != samples.count-1 && !change && !split {continue}
            add(s.date,s.convert(s.pit,to:unit),"Grill",.cyan,gap)
            add(s.date,s.convert(s.setpoint,to:unit),"Setpoint",.yellow,setGap)
        }
        return output
    }
    var body:some View {
        let points=traces()
        let values=points.map(\.value)
        VStack(spacing:9) {
            HStack(spacing:18) {
                Text("Cook history · °"+unit).font(.headline)
                Spacer()
                ForEach(["Probe 1","Probe 2","Grill","Setpoint"],id:\.self){name in
                    HStack(spacing:5){
                        if name=="Setpoint" {Text("┄").foregroundStyle(.yellow)}
                        else {Circle().fill(name=="Probe 1" ? Color.mint:name=="Probe 2" ? .orange:.cyan).frame(width:8,height:8)}
                        Text(name)
                    }
                }
            }
            if !["F","C"].contains(unit) {
                Text("Chart paused until the probe temperature unit is known.").frame(maxHeight:.infinity)
            } else if points.isEmpty {
                Text("Waiting for readings").foregroundStyle(.secondary).frame(maxHeight:.infinity)
            } else {
                Chart(points){p in
                    LineMark(x:.value("Time",p.date),y:.value("Temperature",p.value),series:.value("Series",p.name+String(p.section)))
                        .foregroundStyle(p.color)
                        .interpolationMethod(p.name=="Setpoint" ? .stepEnd:.linear)
                        .lineStyle(StrokeStyle(lineWidth:2,dash:p.name=="Setpoint" ? [6,4]:[]))
                }.chartYScale(domain:((values.min() ?? 0)-6)...((values.max() ?? 1)+6))
                .chartXAxis {AxisMarks(values:.automatic(desiredCount:7)){_ in AxisValueLabel(format:.dateTime.hour().minute())}}
                .chartYAxis {AxisMarks(position:.leading,values:.automatic(desiredCount:5)){_ in AxisGridLine();AxisValueLabel()}}
            }
        }.frame(minHeight:155,maxHeight:.infinity)
    }
}
