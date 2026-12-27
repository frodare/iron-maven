import SwiftUI
import Network
import CryptoKit
import Security

final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping (URLRequest?)->Void) {completionHandler(nil)}
}

enum P2Event {
    case status(String, busy:Bool)
    case disconnected
    case report([Int:Reading], battery:Int?, wifi:Int?)
}

@MainActor protocol P2Service: AnyObject {
    var onEvent: ((P2Event)->Void)? { get set }
    func login(email:String,password:String,region:String,success:@escaping (String)->Void)
    func reconnect()
    func suspendFeed()
    // Stop delivery from the previous session, including pending login callbacks.
    func close()
}

@MainActor final class Monitor: ObservableObject {
    @Published var status="Sign in to listen for P2 reports"
    @Published var signedIn=false
    @Published var busy=false
    @Published var readings=[Int:Reading]()
    @Published var baseBattery:Int?
    @Published var wifi:Int?
    var histories=[Int:History]()
    @Published var unit="?"
    private let service:any P2Service

    init(service:(any P2Service)?=nil) {
        self.service=service ?? LiveP2Service()
        self.service.onEvent={ [weak self] event in
            guard let self else{return}
            switch event {
            case let .status(message,busy):
                if self.status != message {self.status=message}
                if self.busy != busy {self.busy=busy}
            case .disconnected:
                self.readings=[:]
                self.baseBattery=nil
                self.wifi=nil
            case let .report(readings,battery,wifi):
                let now=Date()
                for (index,reading) in readings where reading.fresh(now) {
                    self.histories[index,default:History()].record(reading)
                }
                if self.baseBattery != battery {self.baseBattery=battery}
                if self.wifi != wifi {self.wifi=wifi}
                self.readings=readings
            }
        }
    }

    func login(email:String,password:String,region:String,success:(()->Void)?=nil) {
        signOut()
        service.login(email:email,password:password,region:region){ [weak self] unit in
            guard let self else{return}
            self.unit=unit
            self.signedIn=true
            success?()
        }
    }

    func reconnect() {
        if signedIn {service.reconnect()}
    }

    func suspendFeed() { service.suspendFeed() }
    func signOut() {
        service.close()
        readings=[:]
        baseBattery=nil
        wifi=nil
        busy=false
        histories.removeAll()
        signedIn=false
        unit="?"
        status="Signed out"
    }
}

@MainActor final class LiveP2Service:P2Service {
    var onEvent:((P2Event)->Void)?
    private var account=Account(region:"US")
    private var socket:NWConnection?
    private var mqtt:Subscriber?
    private var heartbeat:Task<Void,Never>?
    private var job:Task<Void,Never>?
    private var retry:Task<Void,Never>?
    private var delay=5
    private var lastPacket=Date()
    private let http:URLSession = {
        let c=URLSessionConfiguration.ephemeral
        #if P2_SIMULATION
        c.protocolClasses=[MockAPI.self]
        #endif
        c.urlCache=nil
        c.httpCookieStorage=nil
        c.urlCredentialStorage=nil
        c.timeoutIntervalForRequest=20
        return URLSession(configuration:c,delegate:NoRedirect(),delegateQueue:nil)
    }()
    private func clearConnection() {
        retry?.cancel()
        retry=nil
        job?.cancel()
        job=nil
        heartbeat?.cancel()
        heartbeat=nil
        socket?.cancel()
        socket=nil
        mqtt=nil
        onEvent?(.disconnected)
    }

    func suspendFeed() { clearConnection() }
    func close() {
        clearConnection()
        account=Account(region:"US")
        delay=5
        onEvent?(.status("Signed out",busy:false))
    }

    func post(_ login:[String:String]?=nil) async throws -> JSON {
        let (data,response)=try await http.data(for:account.request(login:login))
        try Task.checkCancellation()
        guard let http=response as? HTTPURLResponse, http.statusCode==200 else {
            throw Problem("ThermoMaven request failed. Check your connection and account region.")
        }
        guard let result=try JSONSerialization.jsonObject(with:data) as? JSON,
              String(describing:result["code"] ?? "")=="0", let obj=result["data"] as? JSON else {
            throw Problem(login==nil ? "Certificate request declined. Sign out and sign in again." : "Sign-in declined. Check your region, email and password.")
        }
        return obj
    }
    func login(email:String,password:String,region:String,success:@escaping (String)->Void){
        clearConnection()
        account=Account(region:region)
        let body=["accountName":email.trimmingCharacters(in:.whitespacesAndNewlines),"accountPassword":md5(password),"deviceInfo":"P2 Monitor Mac"]
        onEvent?(.status("Signing in…",busy:true))
        job=Task {
            do {
                let data=try await post(body)
                try Task.checkCancellation()
                guard let token=data["token"] as? String,!token.isEmpty else {throw Problem("No session returned.")}
                account.token=token
                let unit=(data["setting"] as? JSON)?["temperatureUnit"] as? String ?? "?"
                job=nil
                reconnect()
                success(["F","C"].contains(unit.uppercased()) ? unit.uppercased() : "?")
            } catch {
                if !Task.isCancelled {job=nil;onEvent?(.status((error as? Problem)?.localizedDescription ?? "ThermoMaven sign-in failed.",busy:false))}
            }
        }
    }
    func reconnect(){
        clearConnection()
        guard account.token != "none" else{return}
        onEvent?(.status("Requesting MQTT certificate…",busy:true))
        job=Task {
            do {
                let info=try await post()
                guard let client=info["clientId"] as? String, !client.isEmpty,
                      let users=info["subTopics"] as? [String],
                      let pass=info["p12Password"] as? String,
                      let raw=info["p12Url"] as? String, let url=URL(string:raw),
                      url.scheme=="https",url.user==nil,url.password==nil,
                      ["file.iot.thermomaven.com","file.iot.thermomaven.de"].contains(url.host ?? ""),
                      url.port==nil || url.port==443 else {throw Problem("Unexpected certificate response.")}
                onEvent?(.status("Loading client certificate…",busy:true))
                let (bytes,response)=try await http.data(from:url)
                try Task.checkCancellation()
                guard (response as? HTTPURLResponse)?.statusCode==200,bytes.count<1048576 else {throw Problem("Certificate download failed.")}
                if let expected=info["p12Md5"] as? String,!expected.isEmpty,md5(bytes) != expected.lowercased(){throw Problem("Certificate integrity check failed.")}
                let options=[kSecImportExportPassphrase as String:pass as Any,kSecImportToMemoryOnly as String:true] as CFDictionary
                var items:CFArray?
                let rc=SecPKCS12Import(bytes as CFData,options,&items)
                guard rc==errSecSuccess,let entry=(items as? [JSON])?.first,
                      let ref=entry[kSecImportItemIdentity as String],CFGetTypeID(ref as CFTypeRef)==SecIdentityGetTypeID(),
                      let identity=sec_identity_create(ref as! SecIdentity) else {throw Problem("Cannot load client identity (\(rc)).")}
                job=nil
                open(identity,client,users)
            } catch {
                if !Task.isCancelled {job=nil;onEvent?(.status((error as? Problem)?.localizedDescription ?? "Connection failed. Check Wi-Fi and retry.",busy:false))}
            }
        }
    }
    func open(_ identity:sec_identity_t,_ client:String,_ users:[String]){
        let tls=NWProtocolTLS.Options()
        sec_protocol_options_set_local_identity(tls.securityProtocolOptions,identity)
        #if P2_SIMULATION
        let c=Simulator.connection(tls)
        #else
        sec_protocol_options_set_tls_server_name(tls.securityProtocolOptions,account.broker)
        let c=NWConnection(host:NWEndpoint.Host(account.broker),port:8883,using:NWParameters(tls:tls))
        #endif
        socket=c
        mqtt=Subscriber(client:client,users:users)
        onEvent?(.status("Connecting to MQTT over TLS…",busy:true))
        lastPacket=Date()
        c.stateUpdateHandler={ [weak self,weak c] state in
            Task { @MainActor in
                guard let self,let c,self.socket===c else{return}
                switch state {
                case .ready:
                    self.send(c,MQTT.connect(client))
                    self.listen(c)
                case .failed,.waiting:self.dropped("MQTT unavailable")
                default:break
                }
            }
        }
        c.start(queue:.main)
        heartbeat=Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds:15_000_000_000)
                guard !Task.isCancelled,let self,self.socket===c else{return}
                if Date().timeIntervalSince(self.lastPacket)>38 {self.dropped("MQTT timed out");return}
                if self.mqtt?.connected==true {self.send(c,Data([192,0]))}
            }
        }
    }
    func dropped(_ reason:String){
        clearConnection()
        let seconds=delay
        delay=min(delay*2,120)
        onEvent?(.status("\(reason) · retrying in \(seconds)s",busy:false))
        retry=Task { [weak self] in
            try? await Task.sleep(nanoseconds:UInt64(seconds)*1_000_000_000)
            if !Task.isCancelled {self?.reconnect()}
        }
    }
    func send(_ c:NWConnection,_ data:Data){
        c.send(content:data,completion:.contentProcessed{ [weak self,weak c] error in
            if error != nil {Task { @MainActor in
                guard let self,let c,self.socket===c else{return}
                self.dropped("Disconnected")
            }}
        })
    }
    func listen(_ c:NWConnection){
        c.receive(minimumIncompleteLength:1,maximumLength:65536){ [weak self,weak c] data,_,done,error in
            Task { @MainActor in
                guard let self,let c,self.socket===c else{return}
                if done || error != nil {self.dropped("Disconnected");return}
                do{
                    if let data {
                        let previousReports=self.mqtt?.reports
                        for packet in try self.mqtt?.receive(data) ?? [] {self.send(c,packet)}
                        self.lastPacket=Date()
                        if let session=self.mqtt {
                            if session.reports != previousReports {
                                self.onEvent?(.report(session.readings,battery:session.baseBattery,wifi:session.wifi))
                                self.delay=5
                            }
                            self.onEvent?(.status(session.status,busy: !session.connected))
                        }
                    }
                    self.listen(c)
                } catch {self.clearConnection(); self.onEvent?(.status(error.localizedDescription,busy:false))}
            }
        }
    }
}

// Local provider used by development builds and previews of the live dashboard.
@MainActor final class StubP2Service:P2Service {
    var onEvent:((P2Event)->Void)?
    private let interval:Duration
    private var worker:Task<Void,Never>?
    private var signedIn=false
    private var sampleIndex=0

    init(interval:Duration = .seconds(2)) {self.interval=interval}

    func login(email:String,password:String,region:String,success:@escaping (String)->Void) {
        close()
        signedIn=true
        reconnect()
        success("F")
    }

    func reconnect() {
        guard signedIn else{return}
        worker?.cancel()
        onEvent?(.disconnected)
        onEvent?(.status("Connecting to simulated P2…",busy:true))
        worker=Task { [weak self,interval] in
            while !Task.isCancelled {
                do {try await Task.sleep(for:interval)} catch {return}
                guard let self,!Task.isCancelled else{return}
                self.emitReport()
            }
        }
    }

    private func emitReport() {
        let now=Date()
        let index=sampleIndex
        let readings=Dictionary(uniqueKeysWithValues:(1...2).map { probe in
            let temperature=Double(106+probe*14)+Double(index % 60)*0.4
            let reading=Reading(internalTemp:temperature,ambient:227+Double(probe),
                received:now,sensors:[temperature,temperature+1.3,temperature+2.7],
                target:probe == 1 ? 165 : 175,elapsed:index*2,remaining:600-index%60*2,
                cook:"stub-cook",active:true,battery:probe == 1 ? 88 : 74)
            return (probe,reading)
        })
        sampleIndex+=1
        onEvent?(.report(readings,battery:82,wifi:-53))
        onEvent?(.status("Simulated P2 · report \(sampleIndex)",busy:false))
    }

    func suspendFeed() { worker?.cancel();worker=nil }
    func close() {
        worker?.cancel()
        worker=nil
        signedIn=false
        sampleIndex=0
        onEvent?(.disconnected)
        onEvent?(.status("Signed out",busy:false))
    }
}
