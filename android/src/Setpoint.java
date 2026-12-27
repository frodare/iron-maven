package local.sweep.monitor;

import java.util.UUID;
import org.json.*;

/** Immutable preview of the exact active device and cook the user is editing. */
final class Setpoint {
    final int channel,old,min,max,step;
    final String unit,device,cook,label;
    private final String recipe;
    private Setpoint(int channel,int old,String unit,String device,String cook,String label,String recipe){
        this.channel=channel;this.old=old;this.unit=unit;this.device=device;
        this.cook=cook;this.label=label;this.recipe=recipe;
        min=channel==3?(unit.equals("C")?75:165):unit.equals("C")?0:32;
        max=channel==3?(unit.equals("C")?260:500):unit.equals("C")?100:212;
        step=channel==3?5:1;
    }
    static Setpoint grill(JSONObject message,String thing,String name)throws JSONException{
        JSONObject s=GrillMode.controller(message,thing),settings=message.optJSONObject("settings");
        int units=s.optInt("units",settings==null?-1:settings.optInt("units",-1));
        int old=s.optInt("set",0),state=s.optInt("system_status",-1);
        if((units!=0&&units!=1)||old<=0||(state!=5&&state!=6)
                ||(s.has("keepwarm")&&GrillMode.flag(s,"keepwarm")!=0))
            throw new JSONException("Wait for an online grill that is preheating or cooking normally.");
        return new Setpoint(3,old,units==1?"F":"C",thing,"",name==null||name.isEmpty()?"Traeger":name,"");
    }
    static Setpoint wired(JSONObject message,String thing,String name)throws JSONException{
        Setpoint chamber=grill(message,thing,name);
        JSONObject status=message.getJSONObject("status");
        int alarm=status.optInt("probe_set",-1);
        if(GrillMode.flag(status,"probe_con")!=1||!GrillMode.temperature(status,"probe")
                ||alarm<(chamber.unit.equals("C")?0:32)||alarm>(chamber.unit.equals("C")?100:212))
            throw new JSONException("Connect the wired probe and wait for a valid alarm setting.");
        return new Setpoint(2,alarm,chamber.unit,thing,"","Wired probe alarm","");
    }
    static Setpoint probe(JSONObject message,String device,int channel,String unit)throws JSONException{
        if(channel<0||channel>1||!"F".equals(unit)||device==null||!device.matches("[A-Za-z0-9_-]+"))
            throw new JSONException("Probe updates require a WT02 reporting Fahrenheit.");
        JSONObject d=message.getJSONObject("cmdData");
        if(!"online".equals(d.optString("globalStatus","online")))throw new JSONException("Base unavailable");
        JSONArray list=d.getJSONArray("probes");
        for(int n=0;n<list.length();n++){
            JSONObject p=list.getJSONObject(n);
            if(!("probe"+(channel+1)).equals(p.optString("probeColor")))continue;
            String cook=p.optString("cookUuid",""),client=p.optString("startClient","");
            if(cook.isEmpty()||!"cooking".equals(p.optString("cookingState"))||
                !p.optBoolean("online",p.optInt("online",1)==1)||!client.matches("android|ios|device")||
                !"manual".equals(p.optString("cookingMode")))break;
            JSONArray params=p.optJSONArray("setParams");
            if(params!=null&&params.length()!=1)break;
            JSONObject param=params==null?p.optJSONObject("setParams"):params.optJSONObject(0);
            int old=param==null?p.optInt("setTemperature"):param.optInt("setTemperature");
            if(old<320||old>2120||old%10!=0)break;
            JSONObject details=p.optJSONObject("cookingData");
            if(details==null&&!client.equals("device"))
                details=new JSONObject().put("dataType","manual").put("dataId","").put("dataName","Manual cook").put("dataImgUrl","");
            JSONObject action=new JSONObject().put("probeColor",p.getString("probeColor")).put("cookingAction",1)
                .put("cookUuid",cook).put("cookingMode","manual").put("startClient",client)
                .put("cookingData",client.equals("device")?JSONObject.NULL:details);
            return new Setpoint(channel,old/10,"F",device,cook,"ThermoMaven P"+(channel+1),action.toString());
        }
        throw new JSONException("Start a manual Fahrenheit cook on this probe first. Iron Maven only edits existing cooks.");
    }
    boolean sameCook(Setpoint other){
        return other!=null&&channel==other.channel&&unit.equals(other.unit)&&device.equals(other.device)&&cook.equals(other.cook);
    }
    boolean allowed(int target){return target>=min&&target<=max&&target%step==0&&target!=old;}
    String path(){return channel>=2?"things/"+device+"/commands":"command/send";}
    JSONObject body(int target)throws JSONException{
        if(!allowed(target))throw new JSONException("Invalid target");
        if(channel>=2)return new JSONObject().put("command",(channel==2?"14,":"11,")+target);
        JSONObject cmd=new JSONObject(recipe).put("setParams",new JSONArray().put(new JSONObject().put("setTemperature",target*10)));
        return new JSONObject().put("cmdId",UUID.randomUUID().toString().replace("-",""))
            .put("cmdType","WT02:cooking:action").put("deviceId",device).put("deviceType","WT02").put("cmdData",cmd);
    }
}
