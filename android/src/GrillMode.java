package local.sweep.monitor;

import org.json.*;

/** Only explicit mode changes on an identified, reporting controller. */
final class GrillMode {
    final String device;
    final int state,smoke,warm,set,units;
    final boolean supported;
    static int flag(JSONObject obj,String key){
        if(obj==null||obj.isNull(key))return -1;
        if(obj.opt(key) instanceof Boolean)return obj.optBoolean(key)?1:0;
        return obj.optInt(key,-1);
    }
    // A malformed measurement or flag cannot authorize a live device command.
    static boolean temperature(JSONObject status,String key){
        double value=status.optDouble(key);
        return value>=-100&&value<=1000;
    }
    static JSONObject controller(JSONObject report,String thing)throws JSONException{
        JSONObject s=report.getJSONObject("status");
        if(thing==null||!thing.matches("[A-Za-z0-9_-]+")||!thing.equals(report.optString("thingName",thing))
            ||(s.has("connected")&&flag(s,"connected")!=1)||!temperature(s,"grill")
            ||(s.has("errors")&&flag(s,"errors")!=0))
            throw new JSONException("Check the grill connection and controller.");
        return s;
    }
    GrillMode(JSONObject report,String thing)throws JSONException{
        JSONObject s=controller(report,thing),cfg=report.optJSONObject("settings");
        device=thing;
        state=s.optInt("system_status",-1);
        smoke=flag(s,"smoke");
        warm=flag(s,"keepwarm");
        set=s.optInt("set",-1);
        units=s.optInt("units",cfg==null?-1:cfg.optInt("units",-1));
        supported=flag(report.optJSONObject("features"),"super_smoke_enabled")==1;
    }
    boolean same(GrillMode other){
        return other!=null&&device.equals(other.device)&&state==other.state&&set==other.set&&units==other.units
            &&smoke==other.smoke&&warm==other.warm&&supported==other.supported;
    }
    boolean smokingRange(){
        return units==1?set>=165&&set<=225:units==0&&set>=74&&set<=107;
    }
    boolean allows(String action){
        if(state!=5&&state!=6)return false;
        switch(action){
            case "shutdown":return true;
            case "warm":return state==6&&warm==0;
            case "resume":return warm==1;
            case "smoke":return state==6&&supported&&smoke==0&&warm==0&&smokingRange();
            case "stopSmoke":return smoke==1;
            default:return false;
        }
    }
    String command(String action)throws JSONException{
        if(!allows(action))throw new JSONException("This mode is unavailable at the current grill settings.");
        switch(action){
            case "shutdown":return "17";
            case "warm":return "18";
            case "resume":return "19";
            case "smoke":return "20";
            case "stopSmoke":return "21";
            default:throw new JSONException("Unknown grill action.");
        }
    }
    boolean confirms(String action){
        if("shutdown".equals(action))return state==8||state==9;
        if(state!=5&&state!=6)return false;
        switch(action){
            case "warm":return warm==1;
            case "resume":return warm==0;
            case "smoke":return smoke==1;
            case "stopSmoke":return smoke==0;
            default:return false;
        }
    }
    JSONObject controls()throws JSONException{
        return new JSONObject().put("state",state).put("smoke",smoke==1).put("warm",warm==1)
            .put("smokeAction",allows("smoke")?"smoke":allows("stopSmoke")?"stopSmoke":"")
            .put("warmAction",allows("warm")?"warm":allows("resume")?"resume":"")
            .put("shutdown",allows("shutdown")).put("unit",units==0?"C":"F")
            .put("supported",supported).put("inRange",smokingRange());
    }
}
