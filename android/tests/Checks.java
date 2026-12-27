package local.sweep.monitor;
import java.io.*;
import org.json.*;

public class Checks {
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args)throws Exception{
        String broker="unit.iot.us-west-2.amazonaws.com";
        check(Feed.grillEndpoint(new java.net.URI("wss://"+broker+"/mqtt?fixture")));
        for(String url:new String[]{"ws://"+broker+"/mqtt","wss://other.amazonaws.com/mqtt",
                "wss://"+broker+":8883/mqtt","wss://"+broker+"/other","wss://user@"+broker+"/mqtt"})
            check(!Feed.grillEndpoint(new java.net.URI(url)));
        System.out.println("PASS: broker address restrictions");
        Readings r=new Readings();
        long now=System.currentTimeMillis();
        JSONObject p1=new JSONObject().put("probeColor","probe1").put("curTemperature",1520)
                .put("areaTemperature",new JSONArray("[1550,1530,1520,1550,1590]"))
                .put("curAmbientTemperature",2420).put("setTemperature",1650);
        JSONObject p2=new JSONObject().put("probeColor","probe2").put("curTemperature",1440);
        JSONObject msg=new JSONObject().put("cmdData",new JSONObject().put("probes",new JSONArray().put(p1).put(p2)));
        r.probes(msg,now);
        JSONArray first=r.snapshot().getJSONArray("rows").getJSONArray(0).getJSONArray(0);
        check(r.online[0]&&r.online[1]&&first.getDouble(1)==152&&first.getDouble(2)==242&&first.getDouble(3)==165&&first.getDouble(8)==159);
        p2.put("cookingState","charging");
        r.probes(msg,now+1);
        check(!r.online[1]);
        p2.remove("cookingState");
        check(!r.probes(msg.put("serverTime",now),now+2)&&!r.online[1]);
        check(!r.probes(msg.put("serverTime",now+1),now+2)&&!r.online[1]);
        check(!r.probes(msg.put("serverTime",now+200000),now+2)&&!r.online[1]);
        check(r.probes(msg.put("serverTime",now+3),now+3)&&r.online[1]);
        check(!r.fresh(0,now));
        JSONObject grill=new JSONObject().put("status",new JSONObject().put("units",0).put("grill",100).put("set",120)
                .put("probe",60).put("probe_con",1).put("pellet_level",65));
        r.grill(grill,now);
        JSONArray pit=r.snapshot().getJSONArray("rows").getJSONArray(2).getJSONArray(0);
        check(pit.getDouble(1)==140&&pit.getDouble(2)==212&&pit.getDouble(4)==248&&r.snapshot().getInt("pellets")==65);
        grill.getJSONObject("status").put("connected",false);
        r.grill(grill,now+1);
        check(!r.online[2]);
        grill.getJSONObject("status").put("connected",true).put("time",now);
        check(!r.grill(grill,now+4)&&!r.online[2]);
        grill.getJSONObject("status").put("connected",false);
        System.out.println("PASS: reordered, duplicated and future reports cannot revive offline devices");
        check(r.nextExpiry(now)>0&&r.nextExpiry(now+120001)==Long.MAX_VALUE);
        check(!r.hasFreshReading(now+120001));
        try{Setpoint.grill(grill,"fixture","885");throw new AssertionError();}catch(JSONException expected){}
        grill.getJSONObject("status").put("connected",true).put("system_status",6);
        Setpoint c=Setpoint.grill(grill,"fixture","885");
        check(c.body(125).getString("command").equals("11,125")&&!c.allowed(120)&&!c.allowed(300)&&!c.allowed(124));
        grill.getJSONObject("status").put("units",1).put("set",225);
        JSONObject status=grill.getJSONObject("status").put("smoke",0).put("keepwarm",0);
        check(!new GrillMode(grill,"fixture").allows("smoke"));
        grill.put("features",new JSONObject().put("super_smoke_enabled",1));
        GrillMode start=new GrillMode(grill,"fixture");
        check(start.command("smoke").equals("20")&&start.command("warm").equals("18")&&start.command("shutdown").equals("17"));
        check(!start.allows("resume")&&!start.allows("ignite")&&!start.confirms("shutdown"));
        status.put("set",250);
        check(!new GrillMode(grill,"fixture").allows("smoke"));
        status.put("set",225).put("system_status",5);
        check(!new GrillMode(grill,"fixture").allows("smoke"));
        status.put("system_status",6).put("smoke",1);
        GrillMode smoking=new GrillMode(grill,"fixture");
        check(smoking.confirms("smoke")&&smoking.command("stopSmoke").equals("21"));
        status.put("smoke",0).put("keepwarm",1);
        status.put("keepwarm",true);
        try{Setpoint.grill(grill,"fixture","885");throw new AssertionError();}catch(JSONException expected){}
        status.put("grill","unavailable");
        try{new GrillMode(grill,"fixture");throw new AssertionError();}catch(JSONException expected){}
        status.put("grill",100);
        GrillMode holding=new GrillMode(grill,"fixture");
        check(holding.confirms("warm")&&holding.command("resume").equals("19")&&!holding.allows("smoke"));
        status.put("system_status",8);
        GrillMode cooling=new GrillMode(grill,"fixture");
        check(cooling.confirms("shutdown")&&!cooling.allows("shutdown")&&!cooling.allows("warm"));
        status.put("system_status",6).put("keepwarm",0);
        System.out.println("PASS: smoke, warm, resume, shutdown and cooldown guards");
        Setpoint f=Setpoint.grill(grill,"fixture","885");
        check(!f.sameCook(c)&&f.allowed(250)&&!f.allowed(501)&&!f.allowed(100)&&f.path().equals("things/fixture/commands"));
        try{Setpoint.wired(grill,"fixture","885");throw new AssertionError();}catch(JSONException expected){}
        grill.getJSONObject("status").put("probe_set",160);
        Setpoint wired=Setpoint.wired(grill,"fixture","885");
        check(wired.channel==2&&wired.path().equals(f.path())&&!wired.sameCook(f));
        check(!wired.allowed(160)&&!wired.allowed(213)&&wired.body(163).getString("command").equals("14,163"));
        grill.getJSONObject("status").put("probe_con",0);
        try{Setpoint.wired(grill,"fixture","885");throw new AssertionError();}catch(JSONException expected){}
        grill.getJSONObject("status").put("system_status",9);
        try{Setpoint.grill(grill,"fixture","885");throw new AssertionError();}catch(JSONException expected){}
        try{Setpoint.probe(msg,"wt02",0,"F");throw new AssertionError();}catch(JSONException expected){}
        for(int i=0;i<2;i++){
            JSONObject p=i==0?p1:p2;
            p.put("cookingState","cooking").put("cookingMode","manual").put("startClient","device")
                .put("cookUuid","cook-"+i).put("setTemperature",1650);
            Setpoint edit=Setpoint.probe(msg,"wt02",i,"F");
            JSONObject action=edit.body(170).getJSONObject("cmdData");
            check(action.getString("cookUuid").equals("cook-"+i)&&action.getString("probeColor").equals("probe"+(i+1)));
            check(action.getJSONArray("setParams").getJSONObject(0).getInt("setTemperature")==1700);
            check(!edit.allowed(165)&&!edit.allowed(213));
            p.put("cookUuid","other");
            check(!edit.sameCook(Setpoint.probe(msg,"wt02",i,"F")));
        }
        System.out.println("PASS: target commands, bounds, stale readings, cook identity, missing cook and shutdown guards");
        String topic="device/WT02/example/pub";
        check(topic.equals(Feed.findTopic(new JSONObject().put("subTopics",new JSONArray().put(topic)))));
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        Mqtt m=new Mqtt(bytes);
        m.connect("fixture");m.subscribe(topic,false);m.packet(192,new byte[0]);
        DataInputStream in=new DataInputStream(new ByteArrayInputStream(bytes.toByteArray()));
        check(in.read()==16&&Mqtt.body(in).readUTF().equals("MQTT"));
        check(in.read()==130);
        DataInputStream sub=Mqtt.body(in);
        check(sub.readUnsignedShort()==1&&sub.readUTF().equals(topic)&&sub.read()==0);
        check(in.read()==192&&Mqtt.body(in).available()==0);
        System.out.println("PASS: Android runtime, HTTP client, both probes, internal sensors, docking, grill, pellets, units, offline and MQTT");
    }
}
