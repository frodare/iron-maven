package local.sweep.monitor;

import org.json.*;

final class Readings {
    private final JSONArray[] rows={new JSONArray(),new JSONArray(),new JSONArray()};
    final boolean[] online=new boolean[3];
    private final Integer[] batteries={null,null};
    final boolean[] docked=new boolean[2];
    final String[] cookIds=new String[2];
    long reportTime;
    private final long[] accepted=new long[2];

    // Reject duplicates and reordering before changing online flags, controls or alerts.
    private boolean accept(int provider,long time,long now,boolean offline){
        if(time>now+120_000)return false;
        long stamp=time<=0||time>now?now:time;
        if(stamp<accepted[provider]||(stamp==accepted[provider]&&!offline))return false;
        accepted[provider]=reportTime=stamp;
        providerOffline=offline;
        return true;
    }
    boolean providerOffline,wiredUnplugged;
    private Object base,pellets;
    private String unit="F";
    String probeStatus="Signed out", grillStatus="Signed out";
    void clear(boolean grill){
        offline(grill);
        accepted[grill?1:0]=0;
        if(grill){rows[2]=new JSONArray();pellets=null;}
        else{rows[0]=new JSONArray();rows[1]=new JSONArray();base=null;batteries[0]=batteries[1]=null;}
    }
    void offline(boolean grill){
        if(grill)online[2]=false;else online[0]=online[1]=false;
    }
    void setUnit(String u){
        if(!u.equals(unit)){clear(true);unit=u;}
    }
    String unit(){return unit;}
    Integer battery(int channel){return batteries[channel];}
    JSONArray history(int channel){return rows[channel];}
    JSONArray latest(int i){return rows[i].optJSONArray(rows[i].length()-1);}
    void restore(int i,JSONArray row){
        int provider=i==2?1:0;
        accepted[provider]=Math.max(accepted[provider],row.optLong(0));
        rows[i].put(row);
    }
    void addDemoRow(int channel,JSONArray row)throws JSONException{
        JSONArray history=rows[channel];
        JSONArray previous=latest(channel);
        if(previous!=null&&row.optLong(0)==previous.optLong(0)){
            history.put(history.length()-1,row);
        }else{
            append(channel,row);
            if(history.length()>3000)history.remove(0);
        }
    }
    boolean fresh(int i,long now){
        JSONArray row=latest(i);
        return online[i]&&row!=null&&now>=row.optLong(0)&&now-row.optLong(0)<(i==2?120000:35000);
    }
    boolean hasFreshReading(long now){
        return fresh(0,now)||fresh(1,now)||(fresh(2,now)&&(!latest(2).isNull(1)||!latest(2).isNull(4)));
    }
    long nextExpiry(long now){
        long delay=Long.MAX_VALUE;
        for(int i=0;i<3;i++)if(fresh(i,now))
            delay=Math.min(delay,latest(i).optLong(0)+(i==2?120000:35000)-now+1);
        return delay;
    }
    String diagnostics(){
        StringBuilder result=new StringBuilder();
        long now=System.currentTimeMillis();
        for(int i=0;i<3;i++){
            JSONArray row=latest(i);
            boolean fresh=fresh(i,now);
            int gaps=0;
            for(int j=1;j<rows[i].length();j++)
                if(rows[i].optJSONArray(j).optLong(0)-rows[i].optJSONArray(j-1).optLong(0)>(i==2?120000:35000))gaps++;
            result.append(i==0?"P1":i==1?" P2":" Grill")
                  .append(" samples=").append(rows[i].length()).append(" fresh=").append(fresh).append(" gaps=").append(gaps);
        }
        return result.toString();
    }
    String summary(long now){
        StringBuilder text=new StringBuilder();
        for(int i=0;i<3;i++){
            JSONArray row=latest(i);
            if(!fresh(i,now))continue;
            for(int j=1;j<=(i==2?2:1);j++){
                if(row.isNull(j))continue;
                if(text.length()>0)text.append("   ");
                text.append(i==0?"P1 ":i==1?"P2 ":j==1?"Food ":"Pit ");
                text.append(Math.round(row.optDouble(j))).append("°").append(unit);
            }
        }
        return text.length()==0?"Waiting for fresh readings":text.toString();
    }
    private void append(int i,JSONArray row){
        JSONArray history=rows[i];
        if(history.length()==0||history.optJSONArray(history.length()-1).optLong(0)<row.optLong(0)){
            history.put(row);
            if(history.length()>10000)history.remove(0);
        }
        online[i]=true;
    }
    private static Integer pct(JSONObject obj,String key){
        int v=obj.optInt(key,-1);return v>=0&&v<=100?v:null;
    }
    private static Object temp(double raw){
        return raw>=-1000&&raw<=8500?raw/10:JSONObject.NULL;
    }
    private static boolean flag(JSONObject d,String key,boolean fallback){
        return d.optBoolean(key,d.optInt(key,fallback?1:0)==1);
    }
    boolean probes(JSONObject msg,long now)throws JSONException{
        JSONObject data=msg.optJSONObject("cmdData");
        long t=msg.optLong("serverTime",0);
        if(t<1000000000000L)t=msg.optLong("serverTimeSecond",t)*1000;
        if(data==null||!accept(0,t,now,"offline".equals(data.optString("globalStatus"))))return false;
        offline(false);
        java.util.Arrays.fill(docked,false);
        if(providerOffline)return true;
        base=pct(data,"batteryValue");
        JSONArray probes=data.optJSONArray("probes");
        if(probes==null)return true;
        for(int j=0;j<probes.length();j++){
            JSONObject p=probes.optJSONObject(j);
            if(p==null)continue;
            String color=p.optString("probeColor");
            int i=color.equals("probe1")?0:color.equals("probe2")?1:-1;
            if(i<0)continue;
            String state=p.optString("cookingState");
            docked[i]=state.equals("charging")||state.equals("charged");
            if(docked[i]||!flag(p,"online",true)||state.equals("offline")||state.equals("removed"))continue;
            Object v=temp(p.optDouble("curTemperature"));
            if(v==JSONObject.NULL)continue;
            cookIds[i]=p.optString("cookUuid");
            if(cookIds[i].isEmpty()&&(state.equals("cooking")||flag(p,"cooking",false)))
                cookIds[i]="active";
            JSONObject params=p.optJSONObject("setParams");
            if(p.optJSONArray("setParams")!=null)params=p.optJSONArray("setParams").optJSONObject(0);
            double target=(params==null?p:params).optDouble("setTemperature",p.optDouble("setTemperature"));
            double ambient=p.optDouble("curAmbientTemperature",p.optDouble("ambientTemperature",p.optDouble("envTemperature")));
            JSONArray row=new JSONArray().put(reportTime).put(v).put(temp(ambient)).put(target>0?temp(target):JSONObject.NULL);
            JSONArray sensors=p.optJSONArray("areaTemperature");
            if(sensors!=null)for(int n=0;n<Math.min(5,sensors.length());n++)row.put(temp(sensors.optDouble(n)));
            append(i,row);
            batteries[i]=pct(p,"batteryValue");
        }
        return true;
    }
    private Object convert(JSONObject s,String key,int source){
        double v=s.optDouble(key);
        if(!(v>=-100&&v<=1000)||source<0||source>1||unit.equals("?")||(key.contains("set")&&v<=0))return JSONObject.NULL;
        if(source==1&&unit.equals("C"))return (v-32)/1.8;
        if(source==0&&unit.equals("F"))return v*1.8+32;
        return v;
    }
    boolean grill(JSONObject msg,long now)throws JSONException{
        JSONObject s=msg.optJSONObject("status"),opts=msg.optJSONObject("settings"),f=msg.optJSONObject("features");
        long t=s==null?0:s.optLong("time",0);
        if(t<1000000000000L)t*=1000;
        if(s==null||!accept(1,t,now,!flag(s,"connected",true)||s.optInt("system_status")==99))return false;
        offline(true);
        wiredUnplugged=false;
        if(providerOffline)return true;
        int source=s.optInt("units",opts==null?-1:opts.optInt("units",-1));
        boolean plugged=flag(s,"probe_con",false);
        wiredUnplugged=!s.isNull("probe_con")&&!plugged;
        pellets=f==null||(flag(f,"pellet_sensor_enabled",true)&&flag(f,"pellet_sensor_connected",true))?pct(s,"pellet_level"):null;
        append(2,new JSONArray().put(reportTime).put(plugged?convert(s,"probe",source):JSONObject.NULL)
            .put(convert(s,"grill",source)).put(plugged?convert(s,"probe_set",source):JSONObject.NULL)
            .put(convert(s,"set",source)));
        return true;
    }
    JSONObject snapshot()throws JSONException{
        return new JSONObject().put("unit",unit).put("rows",new JSONArray().put(rows[0]).put(rows[1]).put(rows[2]))
            .put("online",new JSONArray().put(online[0]).put(online[1]).put(online[2]))
            .put("battery",new JSONArray().put(batteries[0]).put(batteries[1])).put("base",base)
            .put("pellets",pellets).put("status",probeStatus).put("grill",grillStatus);
    }
}
