import SwiftUI
import Security

struct SweepLogin:Codable,Equatable {
    var email:String
    var password:String
    var region:String
}

enum SweepAccount:String {
    case p2="ThermoMaven", grill="Traeger"
    #if P2_PREVIEW
    private static let service="local.p2dashboard.sweep.test."+UUID().uuidString
    #else
    private static let service="local.p2dashboard.sweep.login"
    #endif
    private var query:[String:Any] {
        [kSecClass as String:kSecClassGenericPassword,
         kSecAttrService as String:Self.service,
         kSecAttrAccount as String:rawValue]
    }
    func read() throws -> SweepLogin? {
        var request=query
        request[kSecReturnData as String]=true
        request[kSecMatchLimit as String]=kSecMatchLimitOne
        var item:CFTypeRef?
        let status=SecItemCopyMatching(request as CFDictionary,&item)
        if status==errSecItemNotFound {return nil}
        guard status==errSecSuccess,let data=item as? Data else {throw Problem("Keychain read failed")}
        return try JSONDecoder().decode(SweepLogin.self,from:data)
    }
    func store(_ login:SweepLogin?) throws {
        guard let login else {
            let status=SecItemDelete(query as CFDictionary)
            guard status==errSecSuccess || status==errSecItemNotFound else {throw Problem("Keychain delete failed")}
            return
        }
        let fields:[String:Any]=[kSecValueData as String:try JSONEncoder().encode(login),
                                 kSecAttrLabel as String:"Iron Maven · "+rawValue]
        let item=query.merging(fields){_,new in new}
        var status=SecItemAdd(item as CFDictionary,nil)
        if status==errSecDuplicateItem {status=SecItemUpdate(query as CFDictionary,fields as CFDictionary)}
        guard status==errSecSuccess else {throw Problem("Keychain save failed")}
    }
}

@MainActor extension FormState {
    func saved(_ account:SweepAccount)->SweepLogin? {
        guard !usesStubServices else{return nil}
        do {return try account.read()}
        catch {keychainError="Couldn't read the saved \(account.rawValue) login. Sign in manually.";return nil}
    }
    func save(_ login:SweepLogin?,for account:SweepAccount){
        guard !usesStubServices else{return}
        do {try account.store(login)}
        catch {keychainError="Couldn't \(login == nil ? "remove" : "save") the \(account.rawValue) login in Keychain."}
    }
    func start(_ m:Monitor,_ g:WiFire,_ login:SweepLogin,restore:Bool=false){
        let keep=rememberP2
        m.login(email:login.email,password:login.password,region:login.region){[weak self,weak g] in
            guard let self,let g else{return}
            if !restore {self.save(keep ? login:nil,for:.p2)}
            if let stored=self.saved(.grill) {self.startGrill(g,stored,restore:true)}
            else {self.showGrill=true}
        }
    }
    func startGrill(_ g:WiFire,_ login:SweepLogin,restore:Bool=false){
        let keep=rememberGrill
        g.login(login.email,login.password){[weak self] in
            if !restore {self?.save(keep ? login:nil,for:.grill)}
        }
    }
}
