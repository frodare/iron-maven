package local.sweep.monitor;

import android.app.*;
import android.content.*;
import android.os.*;
import android.widget.Toast;
import java.io.IOException;
import org.json.*;

/** The service owns the subscriptions. Screens attach only to display snapshots. */
public final class Monitor extends Service implements Feed.Listener {
    private static final String[] KEYS={"thermomaven","traeger"};
    private static final String CHANNEL="cook";
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Feed[] feeds=new Feed[2];
    private final JSONObject[] pending=new JSONObject[2];
    private final boolean[] persist=new boolean[2];
    private final JSONObject[] reports=new JSONObject[2];
    private final Setpoint[] offered=new Setpoint[4];
    private final String[] revisions=new String[4];
    private final Change[] changes=new Change[4];
    private GrillMode offeredMode;
    private String modeRevision;
    private ModeChange modeChange;
    private final class ModeChange implements Runnable {
        final String action,device;
        final long after;
        ModeChange(String action,String device,long after){
            this.action=action;this.device=device;this.after=after;
        }
        public void run(){endMode(this,false);}
    }
    private GrillMode currentMode()throws JSONException{
        if(feeds[1]==null||reports[1]==null||!data.fresh(2,System.currentTimeMillis()))
            throw new JSONException("Wait for a fresh grill reading.");
        return new GrillMode(reports[1],feeds[1].deviceId);
    }
    private void endMode(ModeChange attempt,boolean confirmed){
        if(modeChange!=attempt)return;
        main.removeCallbacks(attempt);
        modeChange=null;
        if(!confirmed)reject("Grill command not confirmed. Check the controller before retrying.");
        else push();
    }
    void changeMode(String action,String revision){
        if(inDemo()||action==null)return;
        try{
            GrillMode edit=currentMode();
            if(modeChange!=null||changes[2]!=null||changes[3]!=null||!edit.same(offeredMode)
                    ||!modeRevision.equals(revision)||!edit.allows(action)){
                reject("Grill state changed. Check the current settings.");return;
            }
            Feed f=feeds[1];
            ModeChange attempt=new ModeChange(action,edit.device,data.latest(2).optLong(0));
            modeChange=attempt;
            offeredMode=null;
            main.postDelayed(attempt,90000);
            push();
            new Thread(()->{
                try{f.mode(edit,action);}
                catch(Exception e){main.post(()->endMode(attempt,false));}
            },"Grill mode").start();
        }catch(JSONException e){reject(e.getMessage());}
    }
    private String failure;
    private final class Change implements Runnable {
        final Setpoint edit;
        final int requested;
        final long after;
        Change(Setpoint edit,int requested,long after){
            this.edit=edit;this.requested=requested;this.after=after;
        }
        public void run(){finish(this,"The device did not confirm the change in time.");}
    }
    String failure(){return failure;}
    boolean takeFailure(String expected){
        if(!expected.equals(failure))return false;
        failure=null;return true;
    }
    void reject(String reason){
        failure=failure==null?reason:failure+"\n\n"+reason;
        push();
    }
    // Expose an opaque revision, never device IDs or cook credentials, to the dashboard.
    JSONObject controls()throws JSONException{
        JSONObject result=new JSONObject();
        if(feeds[1]!=null)result.put("grillName",feeds[1].grillName);
        for(int i:new int[]{0,1,2,3}){
            JSONObject control=new JSONObject();
            Change pending=changes[i];
            if(pending!=null){
                control.put("pending",pending.requested).put("unit",pending.edit.unit);
            }else try{
                Setpoint next=preview(i);
                if(!next.sameCook(offered[i])||next.old!=offered[i].old)
                    revisions[i]=java.util.UUID.randomUUID().toString();
                offered[i]=next;
                control.put("revision",revisions[i]).put("value",next.old).put("unit",next.unit)
                    .put("min",next.min).put("max",next.max).put("step",next.step).put("label",next.label);
            }catch(JSONException e){
                offered[i]=null;
                control.put("reason",e.getMessage());
            }
            result.put(Integer.toString(i),control);
        }
        JSONObject modes=new JSONObject();
        try{
            GrillMode next=currentMode();
            if(!next.same(offeredMode))modeRevision=java.util.UUID.randomUUID().toString();
            offeredMode=next;
            modes=next.controls();
            if(changes[2]==null&&changes[3]==null&&modeChange==null)modes.put("revision",modeRevision);
        }catch(JSONException e){offeredMode=null;}
        if(modeChange!=null)modes.put("pending",modeChange.action);
        result.put("modes",modes);
        return result;
    }
    Setpoint preview(int i)throws JSONException{
        if(i>=2&&modeChange!=null)throw new JSONException("Waiting for grill confirmation.");
        boolean grill=i>=2;
        int n=grill?1:0;
        Feed f=feeds[n];
        if(f==null||reports[n]==null||!data.fresh(grill?2:i,System.currentTimeMillis()))
            throw new JSONException("Wait for a fresh "+(grill?"Traeger":"probe")+" reading.");
        if(i==2)return Setpoint.wired(reports[n],f.deviceId,f.grillName);
        return grill?Setpoint.grill(reports[n],f.deviceId,f.grillName):Setpoint.probe(reports[n],f.deviceId,i,data.unit());
    }
    void change(int i,int target,String revision){
        if(inDemo()||(i<0||i>3))return;
        if(changes[i]!=null){push();return;}
        Setpoint edit;
        try{
            edit=preview(i);
            if(!edit.sameCook(offered[i])||edit.old!=offered[i].old||!revisions[i].equals(revision)){
                reject("The device or cook changed. Check the current reading and try again.");return;
            }
            if(!edit.allowed(target)){reject("The requested temperature is outside the allowed range or unchanged.");return;}
        }catch(JSONException e){reject(e.getMessage());return;}
        Feed f=feeds[i>=2?1:0];
        Change attempt=new Change(edit,target,data.latest(i>=2?2:i).optLong(0));
        changes[i]=attempt;
        main.postDelayed(attempt,i>=2?90000:45000);
        push();
        new Thread(()->{
            try{f.change(edit,target);}
            catch(Exception e){main.post(()->finish(attempt,"The connection failed or the device declined the request."));}
        },"Iron Maven setpoint").start();
    }
    private void finish(Change attempt,String issue){
        int i=attempt.edit.channel;
        if(changes[i]!=attempt)return;
        changes[i]=null;
        main.removeCallbacks(attempt);
        if(issue!=null){
            reject(attempt.edit.label+" · "+attempt.requested+"°"+attempt.edit.unit+"\n"+issue+
                " Last target before sending was "+attempt.edit.old+"°"+attempt.edit.unit+". Check the device before retrying.");
        }
    }
    private void cancelChanges(boolean grill){
        if(grill&&modeChange!=null)endMode(modeChange,false);
        for(Change c:changes)if(c!=null&&grill==(c.edit.channel>=2))
            finish(c,"The connection was interrupted.");
    }
    private void verifyChange(boolean grill){
        if(grill&&modeChange!=null){
            try{
                GrillMode next=currentMode();
                if(!next.device.equals(modeChange.device))endMode(modeChange,false);
                else if(data.latest(2).optLong(0)>modeChange.after&&next.confirms(modeChange.action))
                    endMode(modeChange,true);
            }catch(JSONException e){endMode(modeChange,false);}
        }
        for(Change c:changes){
            if(c==null||grill!=(c.edit.channel>=2))continue;
            try{
                int i=c.edit.channel;
                Setpoint update=preview(i);
                if(!c.edit.sameCook(update)){finish(c,"The cook changed.");continue;}
                if(data.latest(grill?2:i).optLong(0)<=c.after)continue;
                if(update.old==c.requested)finish(c,null);
                else if(update.old!=c.edit.old)finish(c,"The device reported a different target.");
                // The previous value can still arrive while a write is in flight.
            }catch(JSONException e){finish(c,"The device is no longer reporting this cook.");}
        }
    }
    private final Local binder=new Local();
    final class Local extends Binder {Monitor service(){return Monitor.this;}}
    @Override public IBinder onBind(Intent intent){return binder;}

    Readings data=new Readings();
    boolean ready;
    Runnable changed;
    private History history;
    private Vault vault;
    private SharedPreferences prefs;
    private boolean attempted,foreground,destroyed,restarting,transition,stopRequested;
    private History.Cook cook;
    private final JSONObject[] staged=new JSONObject[2];
    private final boolean[] rememberStaged=new boolean[2];
    private NotificationManager notifications;
    private CookAlerts alerts;
    private String previous;
    private PowerManager power;
    private PowerManager.WakeLock wake;
    private long renewAt,lastLive;
    private final BroadcastReceiver screen=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent intent){
            updatePower();
            if(Intent.ACTION_SCREEN_ON.equals(intent.getAction()))refresh.run();
        }
    };
    boolean continuous(){return prefs.getBoolean("continuous",false);}
    boolean unrestricted(){return power.isIgnoringBatteryOptimizations(getPackageName());}
    void continuous(boolean enabled){
        prefs.edit().putBoolean("continuous",enabled).apply();
        updatePower();push();
    }
    // Do not hold the CPU awake for an idle base, an inactive grill or a lost network.
    private void updatePower(){
        long now=SystemClock.elapsedRealtime();
        if(foreground&&continuous()&&!power.isInteractive()&&lastLive>0&&now-lastLive<180000){
            if(!wake.isHeld()||now>=renewAt){
                wake.acquire(180000L);
                renewAt=now+90000;
            }
        }else if(wake.isHeld())wake.release();
    }
    private void toast(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
    boolean active(){return foreground;}
    boolean cooking(){return cook!=null&&!stopRequested;}
    boolean transition(){return transition;}
    String cookName(){return cooking()?cook.name:"";}
    boolean endPending(){return stopRequested&&cook!=null&&!transition;}
    long cookStarted(){return cooking()?cook.started:0;}
    boolean accountConfigured(int i){return staged[i]!=null||vault.has(KEYS[i]);}
    History history(){return history;}
    private final boolean[] authenticating=new boolean[2];
    private Feed[] suspended;
    private DemoCook demoCook;
    boolean inDemo(){return demoCook!=null;}
    String demoFrame(){return inDemo()?demoCook.dashboardFrame():null;}
    void demoCommand(String action,int channel,int target,String revision){
        if(inDemo())demoCook.command(action,channel,target,revision);
    }
    boolean shouldResume(){return ready&&cooking()&&!inDemo()&&!attempted;}
    boolean enterDemo(){
        if(inDemo())return true;
        if(!ready||transition)return false;
        if(modeChange!=null){toast("Wait for the grill to confirm the change.");return false;}
        for(Change change:changes)if(change!=null){
            toast("Wait for the device to confirm the target before starting a demo.");return false;
        }
        for(boolean busy:authenticating)if(busy){
            toast("Finish signing in before starting a demo.");return false;
        }
        DemoCook next=new DemoCook(this,main,this::updateDemo,()->{
            leaveDemo();
            toast("Could not run the demo cook.");
        });
        try{next.start(this);}
        catch(IOException e){
            next.close();
            toast("Could not load the demo cook.");
            return false;
        }
        suspended=new Feed[2];
        for(int i=0;i<2;i++)if(feeds[i]!=null)suspended[i]=new Feed(feeds[i]);
        demoCook=next;
        stopFeeds();
        data.offline(false);data.offline(true);
        startForegroundService(new Intent(this,Monitor.class));
        startForeground(1,demoNotification());
        foreground=true;
        updateDemo();
        return true;
    }
    private void updateDemo(){
        if(!inDemo())return;
        CookWidget.publishDemo(this,demoCook.data(),demoCook.time(),demoCook.paused());
        if(changed!=null)changed.run();
    }
    private void closeDemo(){
        if(!inDemo())return;
        demoCook.close();
        demoCook=null;
        suspended=null;
    }
    void leaveDemo(){
        if(!inDemo())return;
        Feed[] resume=suspended;
        closeDemo();
        previous=null;
        for(int i=0;i<2;i++)if(resume[i]!=null){
            begin();feeds[i]=resume[i];feeds[i].start();
        }
        if(cooking()){previous=null;refresh.run();}
        else stopAll();
        push();
    }
    @Override public void onCreate(){
        super.onCreate();
        prefs=getSharedPreferences("monitor",MODE_PRIVATE);
        vault=new Vault(this);
        power=getSystemService(PowerManager.class);
        wake=power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Iron Maven:LiveCook");
        wake.setReferenceCounted(false);
        IntentFilter events=new IntentFilter(Intent.ACTION_SCREEN_OFF);
        events.addAction(Intent.ACTION_SCREEN_ON);
        registerReceiver(screen,events);
        notifications=getSystemService(NotificationManager.class);
        alerts=new CookAlerts(this);
        notifications.createNotificationChannel(new NotificationChannel(CHANNEL,"Live cook",NotificationManager.IMPORTANCE_LOW));
        history=new History(this,main,()->toast("Could not access local temperature history"));
        history.load(data,restored->{
            if(destroyed)return;
            cook=restored;
            ready=true;
            if(stopRequested||(cook!=null&&prefs.getLong("ending_cook",0)==cook.id))pause(false);
            else if(restarting){
                if(shouldResume())resumeFeeds();
                else stopAll();
            }else push();
        });
    }
    private Notification notification(String text){
        String title=cookName();
        if(title.isEmpty())title="Iron Maven";
        int flags=PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,Main.class),flags);
        PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,Monitor.class).setAction("stop"),flags);
        return new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.ic_flame)
            .setLargeIcon(android.graphics.drawable.Icon.createWithResource(this,R.drawable.iron_maven))
            .setContentTitle(title).setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setCategory(Notification.CATEGORY_SERVICE).setContentIntent(open)
            .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
            .addAction(new Notification.Action.Builder(null,"End cook",stop).build()).build();
    }
    private Notification demoNotification(){
        int flags=PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,Main.class),flags);
        PendingIntent end=PendingIntent.getService(this,2,new Intent(this,Monitor.class).setAction("end_demo"),flags);
        return new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.ic_flame)
            .setLargeIcon(android.graphics.drawable.Icon.createWithResource(this,R.drawable.iron_maven))
            .setContentTitle("Iron Maven · Demo cook").setContentText("Simulated temperatures")
            .setCategory(Notification.CATEGORY_SERVICE).setContentIntent(open)
            .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
            .addAction(new Notification.Action.Builder(null,"End demo",end).build()).build();
    }
    private final Runnable refresh=new Runnable(){
        public void run(){
            if(!foreground||!ready||inDemo()||!cooking())return;
            long now=System.currentTimeMillis();
            String next=data.summary(now);
            if(!next.equals(previous)){
                previous=next;
                notifications.notify(1,notification(next));
            }
            main.removeCallbacks(this);
            updatePower();
            CookWidget.publish(Monitor.this,data,now,R.string.cook_widget_waiting);
            // A silent connection must still wake the watchdog while the service is running.
            long delay=Math.min(data.nextExpiry(System.currentTimeMillis()),alerts.check());
            if(wake.isHeld())delay=Math.min(delay,30000);
            if(delay<Long.MAX_VALUE)main.postDelayed(this,delay);
        }
    };
    private void promote(){
        if(foreground)return;
        startForeground(1,notification("Connecting to your cook…"));
        foreground=true;
        previous=null;
    }
    private void begin(){
        if(foreground)return;
        if(!restarting)startForegroundService(new Intent(this,Monitor.class));
        promote();
    }
    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(intent!=null&&"end_demo".equals(intent.getAction())){
            if(inDemo())leaveDemo();
            else if(!foreground)stopSelf();
            return foreground?START_STICKY:START_NOT_STICKY;
        }
        if(intent!=null&&"stop".equals(intent.getAction())){
            pause(false);
            return START_NOT_STICKY;
        }
        if(inDemo())return START_NOT_STICKY;
        if(intent==null){
            restarting=true;
            if(ready){
                if(shouldResume())resumeFeeds();
                else if(!cooking()&&!transition){stopSelf();return START_NOT_STICKY;}
            }
        }
        return START_STICKY;
    }
    private void push(){
        if(inDemo())return;
        if(foreground)refresh.run();
        else updateIdleWidget();
        if(changed!=null)changed.run();
    }
    private void updateIdleWidget(){
        CookWidget.publish(this,null,0,R.string.cook_widget_stopped);
    }
    private void stopFeeds(){
        for(int i=0;i<2;i++){
            if(feeds[i]!=null)feeds[i].stop();
            feeds[i]=null;pending[i]=null;authenticating[i]=false;
            alerts.reset(i);
        }
        main.removeCallbacks(refresh);
        for(Change c:changes)if(c!=null)main.removeCallbacks(c);
        java.util.Arrays.fill(changes,null);
        if(modeChange!=null){
            main.removeCallbacks(modeChange);
            modeChange=null;
            failure="Monitoring stopped before confirmation. Check the grill controller.";
        }
        offeredMode=null;
        java.util.Arrays.fill(offered,null);
        reports[0]=reports[1]=null;
        lastLive=0;updatePower();
    }
    private void stopAll(){
        stopFeeds();
        foreground=false;
        updateIdleWidget();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }
    void startCook(String name,String notes){
        if(!ready||cook!=null||stopRequested||inDemo()||transition)return;
        transition=true;
        // Start the service while the user is interacting with the app.
        startForegroundService(new Intent(this,Monitor.class));
        startForeground(1,notification("Starting "+name+"…"));
        foreground=true;
        push();
        history.start(name,notes,created->{
            if(destroyed)return;
            transition=false;
            cook=created;
            if(stopRequested||created==null){pause(false);return;}
            data=new Readings();
            alerts.newCook();
            failure=null;
            attempted=false;
            resumeFeeds();
        });
    }
    void pause(boolean forget){
        stopRequested=true;
        closeDemo();
        stopFeeds();
        if(forget){
            failure=null;alerts.forget();vault.clear();
            java.util.Arrays.fill(staged,null);
        }
        if(!ready||transition)return;
        foreground=false;
        stopForeground(STOP_FOREGROUND_REMOVE);
        data=new Readings();
        attempted=true;
        History.Cook ended=cook;
        if(ended==null){
            stopRequested=false;
            stopAll();
            push();
            return;
        }
        // An interrupted archive write must not bring the feeds back on restart.
        prefs.edit().putLong("ending_cook",ended.id).commit();
        transition=true;
        push();
        history.finish(ended,saved->{
            if(destroyed)return;
            transition=false;
            if(Boolean.TRUE.equals(saved)){
                prefs.edit().remove("ending_cook").apply();
                cook=null;
                stopRequested=false;
            }
            stopAll();
            push();
        });
    }
    void resumeFeeds(){
        if(!shouldResume())return;
        attempted=true;
        begin();
        for(int i=0;i<2;i++)try{
            if(staged[i]!=null){
                connect(i,staged[i],rememberStaged[i],false);
                staged[i]=null;
            }else if(feeds[i]==null){
                JSONObject saved=vault.read(KEYS[i]);
                if(saved!=null)connect(i,saved,true,true);
            }
        }catch(Exception e){toast("Could not restore "+KEYS[i]+". Sign in again.");}
        previous=null;
        push();
    }
    void signIn(int i,JSONObject credentials,boolean remember)throws JSONException{
        if(inDemo()||transition)return;
        if(cooking())connect(i,credentials,remember,false);
        else{
            staged[i]=credentials;
            rememberStaged[i]=remember;
            push();
        }
    }
    private void connect(int i,JSONObject credentials,boolean remember,boolean restored)throws JSONException{
        if(!cooking())return;
        Feed next=new Feed(i==1,credentials,this);
        begin();
        cancelChanges(i==1);
        if(feeds[i]!=null)feeds[i].stop();
        alerts.reset(i);
        if(!restored)data.clear(i==1);
        pending[i]=restored?null:credentials;persist[i]=remember;
        reports[i]=null;
        authenticating[i]=true;feeds[i]=next;
        status(next,"Signing in…");next.start();
    }
    private boolean current(Feed f){return !destroyed&&cooking()&&feeds[f.grill?1:0]==f;}
    public void connected(Feed f,String unit){
        main.post(()->{
            if(!current(f))return;
            int i=f.grill?1:0;
            authenticating[i]=false;
            if(unit!=null&&!unit.equals(data.unit())){
                data.clear(false);data.setUnit(unit);
            }
            if(pending[i]!=null)try{vault.save(KEYS[i],persist[i]?pending[i]:null);}
            catch(Exception e){toast("Couldn't update saved login");}
            pending[i]=null;push();
        });
    }
    public void status(Feed f,String status){
        main.post(()->{
            if(!current(f))return;
            if(status.startsWith("Sign-in failed")){
                int i=f.grill?1:0;
                authenticating[i]=false;pending[i]=null;feeds[i]=null;
            }
            if(status.startsWith("Disconnected"))alerts.disconnected(f.grill?1:0);
            reports[f.grill?1:0]=null;
            data.offline(f.grill);
            cancelChanges(f.grill);
            if(f.grill)data.grillStatus=status;
            else data.probeStatus=status;
            push();
        });
    }
    public void sample(Feed f,JSONObject report){
        main.post(()->{
            if(!current(f))return;
            try{
                long now=System.currentTimeMillis();
                if(f.grill){
                    if(!data.grill(report,now))return;
                    data.grillStatus=data.online[2]?"Receiving reports":"Grill offline";
                }else{
                    if(!data.probes(report,now))return;
                    int reporting=(data.online[0]?1:0)+(data.online[1]?1:0);
                    data.probeStatus=reporting+(reporting==1?" probe reporting":" probes reporting");
                }
                alerts.sample(f.grill?1:0,f.deviceId,data,now);
                if(data.hasFreshReading(now))lastLive=SystemClock.elapsedRealtime();
                reports[f.grill?1:0]=report;
                verifyChange(f.grill);
                history.save(cook,data);
                push();
            }catch(JSONException e){status(f,"Invalid report");}
        });
    }
    @Override protected void dump(java.io.FileDescriptor fd,java.io.PrintWriter out,String[] args){
        out.println("Iron Maven monitoring="+foreground+" ready="+ready+" continuous="+continuous()+" unrestricted="+unrestricted()+" awake="+wake.isHeld());
        if(ready)out.println(data.diagnostics());
    }
    @Override public void onDestroy(){
        destroyed=true;changed=null;unregisterReceiver(screen);closeDemo();stopAll();history.close();super.onDestroy();
    }
}
