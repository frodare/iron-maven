import SwiftUI
import WebKit

@main enum SweepChecks {
    @MainActor static func main() async throws {
        _ = NSApplication.shared
        #if P2_PREVIEW
        for account in [SweepAccount.p2,.grill] {
            var fixture=SweepLogin(email:"example@example.invalid",password:"test-only",region:"US")
            try account.store(fixture)
            guard try account.read()==fixture else {throw Problem("Keychain add failed")}
            fixture.region="CA"
            try account.store(fixture)
            guard try account.read()==fixture else {throw Problem("Keychain update failed")}
            try account.store(nil)
            guard try account.read()==nil else {throw Problem("Keychain delete failed")}
        }
        print("PASS · isolated Keychain add, restore, update and removal")
        #endif
        let root=URL(fileURLWithPath:FileManager.default.currentDirectoryPath,isDirectory:true)
            .appendingPathComponent("Iron Maven.app/Contents/Resources",isDirectory:true)
        for demo in [false,true] {
            let m=Monitor(service:StubP2Service()),g=WiFire(service:StubGrillService()),f=FormState()
            let t=Date()
            m.demo(t);g.demo(t)
            if demo {f.demoTime=t}
            let source=SweepView(monitor:m,grill:g,form:f)
            let bridge=SweepView.Bridge(source,page:root.appendingPathComponent("sweep/index.html"))
            guard !bridge.allows(root.appendingPathComponent("other.html")),
                  !bridge.allows(URL(string:"https://example.invalid/sweep/index.html"))
                else {throw Problem("Bridge accepted an unexpected page")}
            let config=WKWebViewConfiguration()
            config.userContentController.add(bridge,name:"sweep")
            let view=WKWebView(frame:NSRect(x:0,y:0,width:1000,height:800),configuration:config)
            view.navigationDelegate=bridge
            var url=root.appendingPathComponent("sweep/index.html")
            if demo {url.append(queryItems:[URLQueryItem(name:"demo",value:"1")])}
            view.loadFileURL(url,allowingReadAccessTo:root)
            for _ in 0..<100 {
                if bridge.loaded {break}
                try await Task.sleep(for:.milliseconds(100))
            }
            guard bridge.loaded else {throw Problem("Iron Maven did not load")}
            let result=try await view.evaluateJavaScript("""
            (() => {
              const results=[demo,rows[0].length,document.querySelectorAll('article').length]
              document.querySelector('[data-id="0"]').click()
              results.push(selected, $('#legend').textContent.includes('S1'))
              $('#goal').value=169
              $('#edit').requestSubmit()
              results.push(demo?live(0)[3]:settings[0].goal)
              $('.plot').click()
              results.push(full)
              $('#home').click()
              results.push(!full && selected===null)
              $('#connect').click()
              if(demo)$('#returnLive').click()
              else document.querySelector('[data-send="grill"]').click()
              return results.join(',')
            })()
            """)
            print(result as? String ?? "No result")
            guard result as? String == (demo ? "true,241":"false,91")+",4,0,true,169,true,true" else {throw Problem("Iron Maven interaction failed")}
            try await Task.sleep(for:.milliseconds(100))
            guard demo ? !m.signedIn : f.showGrill else {throw Problem("Native action failed")}
            if !demo {
                f.showGrill=false
                for entering in [true,false] {
                    let button=entering ? "#startDemo" : "#returnLive"
                    _=try await view.evaluateJavaScript("document.querySelector('\(button)').click()")
                    for _ in 0..<100 {
                        try await Task.sleep(for:.milliseconds(50))
                        if bridge.simulating==entering && bridge.loaded {break}
                    }
                    guard bridge.simulating==entering,bridge.loaded else {throw Problem("Provider switch did not finish")}
                    let correct=try await view.evaluateJavaScript("demo===\(entering) && rows[0].length>=\(entering ? 241 : 91)")
                    guard correct as? Bool==true else {throw Problem("Wrong readings after switch")}
                }
            }
            SweepView.dismantleNSView(view,coordinator:bridge)
        }
        print("PASS · Iron Maven WebKit, native readings, demo, gauge details, local targets, chart navigation and native actions")
    }
}
