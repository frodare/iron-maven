import Foundation
import Network
import Security
import SwiftUI

final class MockAPI:URLProtocol {
    static var logins=0
    static var applications=0
    static let fixture=try! Data(contentsOf:URL(fileURLWithPath:"probe.p12"))
    override class func canInit(with request:URLRequest)->Bool {true}
    override class func canonicalRequest(for request:URLRequest)->URLRequest {request}
    override func stopLoading(){}
    override func startLoading(){
        let url=request.url!
        let data:Data
        switch url.path {
        case "/app/account/login":
            Self.logins+=1
            data=Data(#"{"code":"0","data":{"token":"test","setting":{"temperatureUnit":"F"}}}"#.utf8)
        case "/app/mqtt/cert/apply":
            precondition(request.value(forHTTPHeaderField:"x-token")=="test")
            Self.applications+=1
            let certificate:JSON=["clientId":"demo","subTopics":["app/user/1/sub"],
                 "p12Url":"https://file.iot.thermomaven.com/mqtt-cert/probe.p12","p12Password":"fixture","p12Md5":md5(Self.fixture)]
            data=try! JSONSerialization.data(withJSONObject:["code":"0","data":certificate])
        case "/mqtt-cert/probe.p12":data=Self.fixture
        default:fatalError("Unexpected request")
        }
        client?.urlProtocol(self,didReceive:HTTPURLResponse(url:url,statusCode:200,httpVersion:nil,headerFields:nil)!,cacheStoragePolicy:.notAllowed)
        client?.urlProtocol(self,didLoad:data)
        client?.urlProtocolDidFinishLoading(self)
    }
}
@main enum Simulator {
    static func connection(_ tls:NWProtocolTLS.Options)->NWConnection {
        let root=try! Data(contentsOf:URL(fileURLWithPath:"root.der"))
        let anchor=SecCertificateCreateWithData(nil,root as CFData)!
        sec_protocol_options_set_tls_server_name(tls.securityProtocolOptions,"localhost")
        sec_protocol_options_set_verify_block(tls.securityProtocolOptions,{ _,trust,finish in
            let ref=sec_trust_copy_ref(trust).takeRetainedValue()
            SecTrustSetPolicies(ref,SecPolicyCreateSSL(true,"localhost" as CFString))
            SecTrustSetAnchorCertificates(ref,[anchor] as CFArray)
            SecTrustSetAnchorCertificatesOnly(ref,true)
            finish(SecTrustEvaluateWithError(ref,nil))
        },.main)
        let port=UInt16(try! String(contentsOfFile:"port",encoding:.utf8))!
        return NWConnection(host:"127.0.0.1",port:NWEndpoint.Port(rawValue:port)!,using:NWParameters(tls:tls))
    }
    @MainActor static func main() async throws {
        let model=Monitor()
        model.login(email:"demo@example.invalid",password:"fixture",region:"US")
        var last="",sawFirst=false,cleared=false
        for _ in 0..<240 {
            try await Task.sleep(nanoseconds:100_000_000)
            if last != model.status {print(model.status);last=model.status}
            if model.readings[1]?.internalTemp==140.2 && model.readings[2]?.internalTemp==176.3 {sawFirst=true}
            if sawFirst && model.readings.isEmpty {cleared=true}
            if cleared && model.readings[1]?.internalTemp==141.2 && model.readings[2]?.internalTemp==177.3 && model.unit=="F" {
                precondition(MockAPI.logins==1 && MockAPI.applications==2)
                model.signOut()
                precondition(model.readings.isEmpty && !model.signedIn)
                print("PASS · authenticated TLS, two probes, disconnect, automatic reconnect, one sign-in and sign-out")
                return
            }
        }
        print("Simulation timed out")
        exit(1)
    }
}
