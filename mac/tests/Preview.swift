import SwiftUI
@main enum Preview {
    @MainActor static func main() throws {
        let t=Date()
        let monitor=Monitor()
        monitor.demo(t)
        let grill=WiFire()
        grill.demo(t)
        for mode in 3...3 {
            let view=VStack(alignment:.leading,spacing:22){
                HStack {
                    Text("P2 Dashboard").font(.title.bold())
                    Text("SIMULATED").font(.caption.bold()).foregroundStyle(.orange)
                    Spacer()
                    Text("Base  82%     Wi-Fi  −53 dBm")
                }
                PitHeader(grill:grill,now:t,unit:"F",demo:true){}
                HStack(spacing:18){
                    ForEach(1...2,id:\.self){i in
                        ProbePanel(index:i,reading:monitor.readings[i],history:monitor.histories[i]!,time:t,unit:"F",mode:mode)
                    }
                }
                CookPlot(histories:monitor.histories,samples:grill.points,unit:"F")
            }.padding(24).frame(width:1020,height:770).background(Color(red:0.052,green:0.092,blue:0.09)).environment(\.colorScheme,.dark)
            let renderer=ImageRenderer(content:view)
            guard let cg=renderer.cgImage,let png=NSBitmapImageRep(cgImage:cg).representation(using:.png,properties:[:]) else {throw Problem("Render failed")}
            try png.write(to:URL(fileURLWithPath:"mac/dashboard-\(mode).png"))
        }
    }
}
