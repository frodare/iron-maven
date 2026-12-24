import Foundation
import CoreBluetooth
class Discovery: NSObject,CBCentralManagerDelegate,CBPeripheralDelegate {
 var central:CBCentralManager!
 var devices = [CBPeripheral]()
 func run(){
 central = CBCentralManager(delegate:self,queue:nil)
 RunLoop.main.run(until:Date().addingTimeInterval(20))
 }
 func centralManagerDidUpdateState(_ manager:CBCentralManager){
 print("Bluetooth state", manager.state.rawValue)
 if manager.state == .poweredOn {manager.scanForPeripherals(withServices:nil)}
 }
 func centralManager(_ m:CBCentralManager,didDiscover p:CBPeripheral,advertisementData a:[String:Any],rssi:NSNumber){
 let name = (a[CBAdvertisementDataLocalNameKey] as? String) ?? p.name ?? ""
 guard name.range(of:"thermo|maven|auros|wt0?2|^p2",options:[.regularExpression,.caseInsensitive]) != nil else{return}
 print(name,rssi,a[CBAdvertisementDataServiceUUIDsKey] ?? "no advertised services")
 }
}
Discovery().run()
