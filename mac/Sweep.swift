import SwiftUI
import WebKit

// Only normalized readings cross this bridge. Account entry stays in SwiftUI.
struct SweepView:NSViewRepresentable {
    @ObservedObject var monitor:Monitor
    @ObservedObject var grill:WiFire
    @ObservedObject var form:FormState

    @MainActor final class Bridge:NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        let source:SweepView
        var loaded=false
        var entered=false
        var stamp=""
        init(_ source:SweepView){self.source=source}
        func webView(_ view:WKWebView,didFinish navigation:WKNavigation!){
            loaded=true
            stamp=""
            send(view)
        }
        func userContentController(_ controller:WKUserContentController,didReceive msg:WKScriptMessage){
            guard msg.frameInfo.isMainFrame,msg.frameInfo.request.url?.isFileURL==true,
                  let command=msg.body as? String else{return}
            switch command {
            case "home","expand":
                guard let w=msg.webView?.window else{return}
                let full=w.styleMask.contains(.fullScreen)
                if command=="expand" && !full {entered=true;w.toggleFullScreen(nil)}
                if command=="home" {if entered && full {w.toggleFullScreen(nil)};entered=false}
            case "grill":source.form.showGrill=true
            case "retry":source.monitor.reconnect()
            case "exit":
                if source.form.demoTime==nil {
                    source.form.save(nil,for:.p2)
                    source.form.save(nil,for:.grill)
                }
                source.grill.close()
                source.form.demoTime=nil
                source.monitor.signOut()
            default:break
            }
        }
        func send(_ view:WKWebView){
            guard loaded,source.form.demoTime==nil,source.monitor.signedIn else{return}
            let m=source.monitor,g=source.grill
            let unit=m.unit
            let key="\(m.readings[1]?.received.timeIntervalSince1970 ?? 0),\(m.readings[2]?.received.timeIntervalSince1970 ?? 0),\(g.latest?.date.timeIntervalSince1970 ?? 0),\(g.state),\(m.status),\(unit),\(m.baseBattery ?? -1)"
            if key==stamp{return}
            stamp=key
            if CommandLine.arguments.contains("--live-check") {
                let now=Date()
                let fresh=(1...2).map{m.readings[$0]?.fresh(now)==true}
                let current=g.latest.flatMap{now.timeIntervalSince($0.date)<120 ? $0:nil}
                let check="P2 authenticated · P1=\(fresh[0]) P2=\(fresh[1]) TraegerAuthenticated=\(!g.devices.isEmpty) selected=\(g.selection != nil) pit=\(current?.pit != nil) setpoint=\(current?.setpoint != nil) food=\(current?.food != nil) pellets=\(current?.pellets != nil) unit=\(m.unit)"
                FileHandle.standardOutput.write(Data((check+"\n").utf8))
            }
            func box<T>(_ v:T?)->Any {if let v {return v};return NSNull()}
            let probes=(1...2).map{ i -> [[Any]] in
                let rows=m.histories[i]?.points ?? []
                return rows.map{ p in
                    let row:[Any]=[p.received.timeIntervalSince1970*1000,p.internalTemp,box(p.ambient),box(p.target)]
                    return row+p.sensors.map{box($0)}
                }
            }
            let pit=g.points.map{ s -> [Any] in
                [s.date.timeIntervalSince1970*1000,box(s.convert(s.food,to:unit)),box(s.convert(s.pit,to:unit)),box(s.convert(s.foodTarget,to:unit)),box(s.convert(s.setpoint,to:unit))]
            }
            let data:[String:Any]=["rows":probes+[pit],"unit":unit,"status":m.status,"grill":g.state,
                "online":[m.readings[1] != nil,m.readings[2] != nil,g.latest != nil],
                "battery":[box(m.readings[1]?.battery),box(m.readings[2]?.battery)],"base":box(m.baseBattery),"pellets":box(g.latest?.pellets)]
            view.callAsyncJavaScript("window.receive(data)",arguments:["data":data],in:nil,in:.page,completionHandler:nil)
        }
    }
    func makeCoordinator()->Bridge {Bridge(self)}
    func makeNSView(context:Context)->WKWebView{
        let config=WKWebViewConfiguration()
        config.userContentController.add(context.coordinator,name:"sweep")
        let view=WKWebView(frame:.zero,configuration:config)
        view.navigationDelegate=context.coordinator
        let root=Bundle.main.resourceURL!
        var url=root.appendingPathComponent("sweep/index.html")
        if form.demoTime != nil {url.append(queryItems:[URLQueryItem(name:"demo",value:"1")])}
        view.loadFileURL(url,allowingReadAccessTo:root)
        return view
    }
    func updateNSView(_ view:WKWebView,context:Context){context.coordinator.send(view)}
    static func dismantleNSView(_ view:WKWebView,coordinator:Bridge){
        view.configuration.userContentController.removeScriptMessageHandler(forName:"sweep")
    }
}
