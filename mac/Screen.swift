import SwiftUI

final class FormState:ObservableObject {
    @Published var email=""
    @Published var password=""
    @Published var region="US"
    @Published var floating=false
    @Published var mode=0
    @Published var showGrill=false
    @Published var grillEmail=""
    @Published var grillPassword=""
    @Published var demoTime:Date?
    var didLaunchDemo=false
    var triedRestore=false
    @Published var rememberP2=true
    @Published var rememberGrill=true
    @Published var keychainError=""
}
struct Screen:View {
    @StateObject var grill=WiFire()
    @StateObject var monitor=Monitor()
    @StateObject var form=FormState()
    var body:some View {
        #if SWEEP
        Group {
        if monitor.signedIn {
            SweepView(monitor:monitor,grill:grill,form:form)
                .frame(minWidth:740,minHeight:610).preferredColorScheme(.dark)
                .sheet(isPresented:$form.showGrill){GrillLogin(grill:grill,form:form)}
        } else { dashboard }
        }.alert("Sweep Keychain",isPresented:Binding(get:{!form.keychainError.isEmpty},set:{if !$0 {form.keychainError=""}})){
            Button("OK"){form.keychainError=""}
        } message:{Text(form.keychainError)}
        #else
        dashboard
        #endif
    }
    var dashboard:some View {
        VStack(alignment:.leading,spacing:14) {
            HStack {
                Image(systemName:"thermometer.medium").foregroundStyle(.mint)
                Text("P2 Dashboard").bold()
                if form.demoTime != nil {Text("SIMULATED").font(.caption.bold()).foregroundStyle(.orange)}
                if monitor.signedIn {
                    Text("Base  "+battery(monitor.baseBattery)).font(.body)
                    if let wifi=monitor.wifi {Text("Wi-Fi  \(wifi) dBm").font(.body).foregroundStyle(.secondary)}
                }
                Spacer()
                Button {
                    form.floating.toggle()
                    NSApp.keyWindow?.level=form.floating ? .floating : .normal
                } label:{Image(systemName:form.floating ? "pin.fill":"pin")}.help("Keep window on top")
            }.font(.title)
            if monitor.signedIn {
                HStack {
                    Text("Temperature history").font(.headline)
                    Spacer()
                    Picker("History",selection:$form.mode){
                        Text("Grill & probes").tag(3)
                        Text("Food & target").tag(0)
                        Text("Internal sensors").tag(1)
                        Text("Food & ambient").tag(2)
                    }.pickerStyle(.segmented).labelsHidden().frame(width:550)
                }
                TimelineView(.periodic(from:.now,by:1)){ tick in
                    let now=form.demoTime ?? tick.date
                    PitHeader(grill:grill,now:now,unit:monitor.unit,demo:form.demoTime != nil){form.showGrill=true}
                    HStack(spacing:18) {
                        ForEach(1...2,id:\.self){i in
                            ProbePanel(index:i,reading:monitor.readings[i],history:monitor.histories[i] ?? History(),time:form.demoTime ?? tick.date,unit:monitor.unit,mode:form.mode)
                        }
                    }
                }
                if form.mode==3 {
                    CookPlot(histories:monitor.histories,samples:grill.points,unit:monitor.unit)
                }
                HStack {
                    Text(monitor.status).foregroundStyle(.mint)
                    Spacer()
                    if monitor.busy {ProgressView().controlSize(.small)}
                    if form.demoTime != nil { Button("Exit demo"){grill.close();monitor.signOut();form.demoTime=nil;form.mode=0} } else {
                    Button("Reconnect"){monitor.reconnect()}.disabled(monitor.busy)
                    Button("Sign out"){grill.close();monitor.signOut();form.mode=0} }
                }
                Text("Finish times are estimates. Trend uses recent heating and can change during a stall. Verify readings and alarms on the P2.")
                    .foregroundStyle(.secondary)
                if monitor.unit=="?" {Text("Unit unknown. Numbers are in the device’s configured scale.").foregroundStyle(.orange)}
            } else {
                Text("Connect to ThermoMaven").font(.title2.bold())
                Text("This unofficial, read-only client connects directly over Wi-Fi. Signing in may interrupt your phone session. Use a shared account if you need both.")
                    .foregroundStyle(.secondary).fixedSize(horizontal:false,vertical:true)
                VStack(spacing:14){
                    TextField("ThermoMaven email",text:$form.email)
                    SecureField("Password",text:$form.password)
                    #if SWEEP
                    Toggle("Remember ThermoMaven in macOS Keychain and sign in on launch",isOn:$form.rememberP2)
                    #endif
                    HStack {
                        Picker("Account region",selection:$form.region){
                            ForEach(["US","CA","AU","NZ","GB","DE","FR","ES","IT"],id:\.self){ Text($0) }
                        }.frame(width:180)
                        Spacer()
                        Button("Sign in and monitor"){
                            #if SWEEP
                            form.start(monitor,grill,SweepLogin(email:form.email,password:form.password,region:form.region))
                            #else
                            monitor.login(email:form.email,password:form.password,region:form.region)
                            #endif
                            form.password=""
                            form.email=""
                        }.keyboardShortcut(.defaultAction).disabled(form.password.isEmpty || form.email.isEmpty)
                    }
                }.textFieldStyle(.roundedBorder).controlSize(.large).disabled(monitor.busy)
                HStack {
                    if monitor.busy {ProgressView().controlSize(.small)}
                    Text(monitor.status).foregroundStyle(.mint)
                }
                Button("Preview dashboard with simulated data"){
                    let now=Date()
                    form.demoTime=now
                    monitor.demo(now);grill.demo(now);form.mode=3
                }.disabled(monitor.busy)
                #if SWEEP
                Button("Forget both saved logins"){form.save(nil,for:.p2);form.save(nil,for:.grill)}.disabled(monitor.busy)
                #else
                Text("The session stays in memory until you sign out or quit. No local server is needed.").foregroundStyle(.secondary)
                #endif
            }
        }.padding(24).frame(minWidth:monitor.signedIn ? 900:720,minHeight:monitor.signedIn ? 790:490)
         .background(Color(red:0.052,green:0.092,blue:0.09)).preferredColorScheme(.dark)
         .sheet(isPresented:$form.showGrill){GrillLogin(grill:grill,form:form)}
         .onAppear {
             #if SWEEP
             if !form.triedRestore {
                 form.triedRestore=true
                 if !CommandLine.arguments.contains("--demo"),let stored=form.saved(.p2){
                     form.region=stored.region
                     form.start(monitor,grill,stored,restore:true)
                 }
             }
             #endif
             if CommandLine.arguments.contains("--demo") && !monitor.signedIn && !form.didLaunchDemo {
                 form.didLaunchDemo=true
                 let now=Date()
                 form.demoTime=now
                 monitor.demo(now);grill.demo(now);form.mode=3
             }
         }
    }
}
#if !P2_PREVIEW
@main struct P2App:App {
    var body:some Scene {
        Window(Bundle.main.object(forInfoDictionaryKey:"CFBundleName") as? String ?? "P2 Dashboard",id:"p2"){Screen()}.defaultSize(width:1050,height:830)
            .windowResizability(.contentMinSize)
    }
}

#endif
