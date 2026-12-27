package local.sweep.monitor;

import android.content.*;
import android.os.SystemClock;
import org.json.JSONArray;

/** Evaluates accepted live readings and tracks silence independently of the dashboard. */
final class CookAlerts {
    private static final String[] LABELS={"P1","P2","Wired probe","Grill"};
    private static final long PROBE_LOSS=60_000, GRILL_LOSS=180_000, PROVIDER_LOSS=30_000;
    private final CookNotifications notifications;
    private final SharedPreferences state;
    private final String[] devices=new String[2];
    private final long[] lastReport={0,0};
    private final long[] disconnectAt={0,0};
    private final boolean[] providerAlerted=new boolean[2];
    private final long[] seen={0,0,0,0};
    private final boolean[] lost=new boolean[4];

    CookAlerts(Context context){
        notifications=new CookNotifications(context);
        state=context.getSharedPreferences("cook_alerts",Context.MODE_PRIVATE);
    }
    private int first(int provider){return provider==0?0:2;}
    private int end(int provider){return provider==0?2:4;}
    private String providerName(int provider){return provider==0?"ThermoMaven":"Traeger";}
    private void clearChannel(int i){
        seen[i]=0;
        lost[i]=false;
        notifications.clear(30+i);
    }
    void reset(int provider){
        devices[provider]=null;
        lastReport[provider]=disconnectAt[provider]=0;
        providerAlerted[provider]=false;
        notifications.clear(40+provider);
        for(int i=first(provider);i<end(provider);i++)clearChannel(i);
    }
    void newCook(){
        // Device IDs and alarm values can be reused across separate sessions.
        SharedPreferences.Editor edit=state.edit();
        for(String key:state.getAll().keySet())if(key.startsWith("target."))edit.remove(key);
        edit.apply();
        for(int i=0;i<3;i++)notifications.clear(20+i);
    }
    void forget(){
        state.edit().clear().apply();
        for(int i=0;i<3;i++)notifications.clear(20+i);
        for(int i=0;i<2;i++){
            notifications.clear(50+i);
            notifications.clear(60+i);
        }
    }
    void disconnected(int provider){
        if(disconnectAt[provider]!=0)return;
        for(int i=first(provider);i<end(provider);i++)if(seen[i]!=0){
            disconnectAt[provider]=SystemClock.elapsedRealtime();
            return;
        }
    }
    void sample(int provider,String device,Readings data,long now){
        if(device==null||device.isEmpty())return;
        if(!device.equals(devices[provider])){
            reset(provider);
            devices[provider]=device;
        }
        long freshness=provider==0?35_000:120_000;
        if(data.reportTime<lastReport[provider]||now-data.reportTime>=freshness)return;
        lastReport[provider]=data.reportTime;
        if(data.providerOffline){disconnected(provider);return;}
        long elapsed=SystemClock.elapsedRealtime();
        boolean receiving=false;
        for(int i=first(provider);i<end(provider);i++){
            if(i<2&&data.docked[i]){clearChannel(i);clearGoal(i,device);continue;}
            int rowIndex=Math.min(i,2);
            JSONArray row=data.latest(rowIndex);
            int column=i==3?2:1;
            if(!data.fresh(rowIndex,now)||row.optLong(0)!=data.reportTime||row.isNull(column))continue;
            seen[i]=Math.max(1,elapsed-(now-data.reportTime));
            receiving=true;
            if(lost[i]){
                lost[i]=false;
                notifications.clear(30+i);
            }
            if(i<2)battery(i,device,data.battery(i));
            if(i<3){
                String cook=i==2?"wired":data.cookIds[i];
                if(cook!=null&&!cook.isEmpty())
                    target(i,device,cook,data.unit(),row.optDouble(1),row.optDouble(3));
                else clearGoal(i,device);
            }
        }
        if(provider==1&&data.wiredUnplugged)clearGoal(2,device);
        if(receiving){
            disconnectAt[provider]=0;
            if(providerAlerted[provider])notifications.clear(40+provider);
            providerAlerted[provider]=false;
        }
    }
    private String goalKey(int i,String device){return "target."+i+"."+device;}
    private void clearGoal(int i,String device){
        String key=goalKey(i,device);
        if(state.contains(key))state.edit().remove(key).remove(key+".armed").apply();
    }
    private void target(int i,String device,String cook,String unit,double value,double goal){
        if(!("F".equals(unit)||"C".equals(unit)))return;
        if(!Double.isFinite(goal)){clearGoal(i,device);return;}
        String key=goalKey(i,device);
        String goalId=cook+":"+unit+":"+goal;
        if(!goalId.equals(state.getString(key,""))){
            state.edit().putString(key,goalId).putBoolean(key+".armed",value<goal).apply();
        }else if(value>=goal&&state.getBoolean(key+".armed",false)){
            state.edit().putBoolean(key+".armed",false).apply();
            notifications.post(CookNotifications.TARGET,20+i,i,LABELS[i]+" reached its target",
                Math.round(value)+"°"+unit+" · Target "+Math.round(goal)+"°"+unit);
        }
    }
    private void battery(int i,String device,Integer percent){
        if(percent==null)return;
        String key="battery."+i+"."+device;
        int previous=state.getInt(key,0);
        int next=percent<=10?2:percent<=20?Math.max(previous,1):percent>=25?0:previous;
        if(next==previous)return;
        state.edit().putInt(key,next).apply();
        if(next>0){
            boolean critical=next==2;
            if(critical)notifications.clear(50+i);
            notifications.post(critical?CookNotifications.CRITICAL:CookNotifications.BATTERY,
                (critical?60:50)+i,i,LABELS[i]+(critical?" battery critical":" battery low"),percent+"% remaining");
        }else{
            notifications.clear(50+i);
            notifications.clear(60+i);
        }
    }
    long check(){
        long now=SystemClock.elapsedRealtime(),delay=Long.MAX_VALUE;
        for(int p=0;p<2;p++){
            if(disconnectAt[p]!=0){
                long remaining=disconnectAt[p]+PROVIDER_LOSS-now;
                if(remaining>0)delay=Math.min(delay,remaining);
                else if(!providerAlerted[p]){
                    providerAlerted[p]=true;
                    for(int i=first(p);i<end(p);i++){
                        notifications.clear(30+i);
                        lost[i]=false;
                    }
                    notifications.post(CookNotifications.CONNECTION,40+p,CookNotifications.OPEN_CONNECTIONS,
                        providerName(p)+" connection lost","Waiting for fresh readings.");
                }
                continue;
            }
            for(int i=first(p);i<end(p);i++){
                if(seen[i]==0||lost[i])continue;
                long remaining=seen[i]+(i<2?PROBE_LOSS:GRILL_LOSS)-now;
                if(remaining>0)delay=Math.min(delay,remaining);
                else{
                    lost[i]=true;
                    notifications.post(CookNotifications.CONNECTION,30+i,i,LABELS[i]+" stopped reporting",
                        "Open Iron Maven to check the connection.");
                }
            }
        }
        return delay;
    }
}
