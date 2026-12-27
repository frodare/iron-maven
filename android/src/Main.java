package local.sweep.monitor;

import android.app.*;
import android.content.*;
import android.content.res.ColorStateList;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.graphics.drawable.RippleDrawable;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.text.InputType;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import android.window.OnBackInvokedDispatcher;
import java.io.*;
import org.json.*;

public class Main extends Activity {
    private static final String ROOT="https://appassets.androidplatform.net/";
    private Monitor monitor;
    private boolean visible,loaded,demo,serviceDemo,rendererGone;
    private WebView web;
    private int alertDestination=-1;
    private final ServiceConnection connection=new ServiceConnection(){
        public void onServiceConnected(ComponentName name,IBinder binder){
            monitor=((Monitor.Local)binder).service();
            monitor.changed=Main.this::serviceChanged;
            if(demo&&!monitor.inDemo()&&monitor.active())load(false);
            serviceChanged();
            showIfReady();
        }
        public void onServiceDisconnected(ComponentName name){monitor=null;}
    };
    private void serviceChanged(){
        if(monitor.inDemo()!=serviceDemo){
            load(monitor.inDemo());
        }else if(monitor.shouldResume())showIfReady();
        else push();
    }
    private void showIfReady(){
        if(!loaded||monitor==null||!visible)return;
        if(demo){push();return;}
        if(!monitor.ready)return;
        if(monitor.shouldResume())monitor.resumeFeeds();
        push();
    }
    private void notifications(){
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=0
                &&!getPreferences(0).getBoolean("asked",false)){
            getPreferences(0).edit().putBoolean("asked",true).apply();
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},1);
        }
    }
    @Override public void onStart(){super.onStart();visible=true;showIfReady();}
    @Override public void onResume(){
        super.onResume();
        CookTimer.restore(this);
        refreshTimer();
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        setIntent(intent);
        readAlert(intent);
        showAlert();
    }
    private void readAlert(Intent intent){
        if(!"local.sweep.monitor.OPEN_ALERT".equals(intent.getAction()))return;
        int destination=intent.getIntExtra("alertDestination",-1);
        if(destination>=0&&destination<=CookNotifications.OPEN_CONNECTIONS)alertDestination=destination;
    }
    private void showAlert(){
        if(!loaded||!visible||monitor==null||!monitor.ready||alertDestination<0)return;
        if(!demo)web.evaluateJavascript("window.openCookAlert("+alertDestination+")",null);
        else if(alertDestination==CookNotifications.OPEN_TIMER)
            showDialog(new AlertDialog.Builder(this).setTitle(CookTimer.name(this)+" finished")
                .setPositiveButton("OK",null).create());
        alertDestination=-1;
    }
    private void refreshTimer(){
        if(!loaded||demo)return;
        web.evaluateJavascript("window.cookTimer("+CookTimer.deadline(this)+","
            +JSONObject.quote(CookTimer.name(this))+")",null);
    }
    private void notificationSettings(){
        NotificationManager manager=getSystemService(NotificationManager.class);
        String permission=manager.areNotificationsEnabled()?"Android notifications are enabled."
            :"Android notifications are blocked. Enable them in system settings.";
        AlertDialog.Builder dialog=new AlertDialog.Builder(this).setTitle("Cook notifications")
            .setMessage(permission+(CookTimer.canScheduleExactly(this)?"":"\n\nAllow Alarms & reminders for on-time timer alerts. Android may delay timers without this access."))
            .setPositiveButton("Notification settings",(d,w)->startActivity(
                new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName())))
            .setNegativeButton("Close",null);
        if(!CookTimer.canScheduleExactly(this))dialog.setNeutralButton("Alarms & reminders",(d,w)->
            startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:"+getPackageName()))));
        showDialog(dialog.create());
    }
    private void showDialog(AlertDialog dialog){
        dialog.show();
        for(int slot:new int[]{DialogInterface.BUTTON_POSITIVE,DialogInterface.BUTTON_NEGATIVE,DialogInterface.BUTTON_NEUTRAL}){
            Button button=dialog.getButton(slot);
            if(button==null||button.getVisibility()!=View.VISIBLE)continue;
            boolean primary=slot==DialogInterface.BUTTON_POSITIVE;
            GradientDrawable outline=new GradientDrawable();
            outline.setColor(primary?0xff112027:0xff171b1f);
            outline.setStroke(dp(1),primary?0xff337486:0xff626b70);
            outline.setCornerRadius(dp(7));
            button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x3041e5ff),
                new InsetDrawable(outline,dp(3),dp(4),dp(3),dp(4)),null));
            button.setTextColor(primary?0xff41e5ff:0xffd5e1e6);
            button.setAllCaps(false);
            button.setMinimumHeight(dp(48));
            button.setPadding(dp(13),dp(7),dp(13),dp(7));
        }
    }
    @Override public void onStop(){visible=false;super.onStop();}
    private int dp(int v){return Math.round(getResources().getDisplayMetrics().density*v);}
    private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        bindService(new Intent(this,Monitor.class),connection,BIND_AUTO_CREATE);
        web=new WebView(this);
        // The emulator GPU can leave stale tiles when the SVG charts redraw.
        if("ranchu".equals(Build.HARDWARE)||"goldfish".equals(Build.HARDWARE))
            web.setLayerType(View.LAYER_TYPE_SOFTWARE,null);
        web.setBackgroundColor(Color.rgb(5,5,5));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.addJavascriptInterface(new Commands(),"SweepNative");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail){
                loaded=false;
                rendererGone=true;
                if(view.getParent() instanceof ViewGroup)((ViewGroup)view.getParent()).removeView(view);
                view.destroy();
                if(!isFinishing()&&!isDestroyed())recreate();
                return true;
            }
            public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri uri=r.getUrl();
                String url=uri.toString();
                if(url.startsWith(ROOT)){
                    String path=uri.getPath().substring(1);
                    if(path.equals("sweep/iron-maven.png"))
                        return new WebResourceResponse("image/png",null,getResources().openRawResource(R.drawable.iron_maven));
                    if(path.matches("(sweep|concepts)/[a-z-]+[.](js|css|html)")){
                        String mime=path.endsWith(".css")?"text/css":path.endsWith(".js")?"application/javascript":"text/html";
                        try{return new WebResourceResponse(mime,"UTF-8",getAssets().open(path));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
        });
        FrameLayout frame=new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(5,5,5));
        frame.addView(web);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::back);
        setContentView(frame);
        // A cold preview launch never interrupts a running cook.
        readAlert(getIntent());
        load(getIntent().getBooleanExtra("demo",false),false);
    }
    private void load(boolean sample){
        load(sample,sample);
    }
    private void load(boolean sample,boolean shared){
        if(rendererGone)return;
        loaded=false;demo=sample;serviceDemo=shared;
        web.loadUrl(ROOT+"sweep/index.html"+(serviceDemo?"?demo=1&serviceDemo=1":demo?"?demo=1":""));
    }
    private void back(){if(!loaded){moveTaskToBack(true);return;}web.evaluateJavascript("window.androidBack && window.androidBack()",null);}
    @Override public void onBackPressed(){back();}
    private void push(){
        if(!loaded||monitor==null||!visible||isDestroyed())return;
        if(serviceDemo){
            String frame=monitor.demoFrame();
            if(frame!=null)web.evaluateJavascript("window.receiveDemo("+frame+")",null);
            return;
        }
        if(demo)return;
        if(!monitor.ready)return;
        if(monitor.shouldResume()){monitor.resumeFeeds();return;}
        if(monitor.active())notifications();
        try{
            JSONObject snapshot=monitor.data.snapshot();
            snapshot.put("controls",monitor.controls()).put("cookStarted",monitor.cookStarted());
            if(!monitor.cooking()){
                snapshot.put("status",monitor.accountConfigured(0)?"Account ready":"Add an account");
                snapshot.put("grill",monitor.accountConfigured(1)?"Account ready":"Add an account");
            }
            String error=monitor.failure();
            JSONObject cook=new JSONObject().put("active",monitor.cooking()).put("busy",monitor.transition())
                .put("endPending",monitor.endPending()).put("name",monitor.cookName()).put("started",monitor.cookStarted())
                .put("probeAccount",monitor.accountConfigured(0)).put("grillAccount",monitor.accountConfigured(1))
                .put("continuous",monitor.continuous());
            web.evaluateJavascript("window.monitorState("+cook+");window.receive("+snapshot+")",
                ignored->{
                    if(error==null||!visible||demo||isDestroyed()||monitor==null||!monitor.takeFailure(error))return;
                    showDialog(new AlertDialog.Builder(this).setTitle("Change not confirmed").setMessage(error)
                        .setPositiveButton("OK",null).create());
                });
            showAlert();
        }catch(JSONException ignored){toast("Could not display readings");}
    }
    @Override public void onDestroy(){
        loaded=false;
        if(monitor!=null)monitor.changed=null;
        unbindService(connection);
        if(!rendererGone){web.removeJavascriptInterface("SweepNative");web.destroy();}
        super.onDestroy();
    }
    private boolean cookPage(){
        return !isDestroyed()&&visible&&loaded&&!demo&&monitor!=null&&monitor.ready;
    }
    private void sendCookData(String method,JSONObject data){
        if(cookPage())web.evaluateJavascript("window."+method+"("+data+")",null);
    }
    private static String limitText(String value,int limit){
        String text=value==null?"":value.trim();
        return text.length()>limit?text.substring(0,limit):text;
    }
    public final class Commands {
        @JavascriptInterface public void startCook(String name,String notes){
            runOnUiThread(()->{
                if(!cookPage())return;
                String title=limitText(name,80);
                if(!title.isEmpty())monitor.startCook(title,limitText(notes,2000));
            });
        }
        @JavascriptInterface public void cookHistory(){
            runOnUiThread(()->{if(cookPage())monitor.history().list(data->sendCookData("receiveCookHistory",data));});
        }
        @JavascriptInterface public void savedCook(String id){
            runOnUiThread(()->{if(cookPage())monitor.history().open(id,data->sendCookData("receiveSavedCook",data));});
        }
        @JavascriptInterface public void keepCooks(int keep){
            runOnUiThread(()->{
                if(cookPage()&&keep>=1&&keep<=500)
                    monitor.history().setLimit(keep,saved->{
                        if(cookPage())monitor.history().list(data->sendCookData("receiveCookHistory",data));
                    });
            });
        }
        @JavascriptInterface public void saveCookNotes(String id,String notes){
            runOnUiThread(()->{
                if(cookPage())monitor.history().notes(id,limitText(notes,2000),saved->{
                    if(cookPage()&&Boolean.TRUE.equals(saved))toast("Notes saved");
                });
            });
        }
        @JavascriptInterface public void demoCommand(String action,int channel,int target,String revision){
            runOnUiThread(()->{
                if(!isDestroyed()&&visible&&loaded&&serviceDemo&&monitor!=null)
                    monitor.demoCommand(action,channel,target,revision);
            });
        }
        @JavascriptInterface public void startTimer(int minutes,String label){
            runOnUiThread(()->{
                if(isDestroyed()||!visible||!loaded||demo||minutes<1||minutes>1440)return;
                String name=label==null?"":label.trim();
                if(name.length()>48)name=name.substring(0,48);
                boolean exact=CookTimer.start(Main.this,minutes,name);
                notifications();
                refreshTimer();
                if(!exact)toast("Android may delay this timer. See Settings → Cook notifications.");
                else if(!getSystemService(NotificationManager.class).areNotificationsEnabled())
                    toast("Allow Iron Maven notifications for timer alerts.");
            });
        }
        @JavascriptInterface public void cancelTimer(){
            runOnUiThread(()->{
                if(isDestroyed()||!visible||!loaded||demo)return;
                CookTimer.cancel(Main.this);
                refreshTimer();
            });
        }
        @JavascriptInterface public void grillMode(String action,String revision){
            runOnUiThread(()->{
                if(isDestroyed()||monitor==null||demo||!loaded)return;
                if(!visible){monitor.reject("App left the screen before the change was sent.");return;}
                monitor.changeMode(action,revision);
            });
        }
        @JavascriptInterface public void setTarget(int channel,int target,String revision){
            runOnUiThread(()->{
                if(isDestroyed()||monitor==null||demo||!loaded)return;
                if(!visible){monitor.reject("Iron Maven left the screen before the change was sent.");return;}
                monitor.change(channel,target,revision);
            });
        }
        @JavascriptInterface public void action(String command){
            runOnUiThread(()->{
                if(isDestroyed()||rendererGone||command==null)return;
                if(!"ready".equals(command)&&(!loaded||!visible))return;
                if(demo&&!java.util.Arrays.asList("ready","home","expand","endDemo","background").contains(command))return;
                switch(command){
                    case "ready":
                        loaded=true;showIfReady();refreshTimer();showAlert();break;
                    case "notifications":notificationSettings();break;
                    case "stop":if(cookPage())monitor.pause(false);break;
                    case "power":powerSettings();break;
                    case "retry":signIn(0);break;
                    case "grill":signIn(1);break;
                    case "demo":
                        if(monitor!=null&&monitor.enterDemo())notifications();
                        else web.evaluateJavascript("document.querySelector('#account').showModal()",null);
                        break;
                    case "endDemo":
                        if(serviceDemo&&monitor!=null)monitor.leaveDemo();
                        else if(demo)load(false);
                        break;
                    case "exit":
                        if(!cookPage())return;
                        showDialog(new AlertDialog.Builder(Main.this)
                            .setTitle("Forget both accounts?")
                            .setMessage("This removes saved logins from this phone and ends any active cook. Cook history is kept.")
                            .setNegativeButton("Cancel",null)
                            .setPositiveButton("Forget accounts",(d,w)->{
                                if(cookPage()){monitor.pause(true);load(false);}
                            }).create());
                        break;
                    case "expand":case "home":
                        if(Build.VERSION.SDK_INT>=30&&web.getWindowInsetsController()!=null){
                            WindowInsetsController c=web.getWindowInsetsController();
                            if(command.equals("expand")){
                                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                                c.hide(WindowInsets.Type.systemBars());
                            }else c.show(WindowInsets.Type.systemBars());
                        }
                        break;
                    case "background":moveTaskToBack(true);break;
                }
            });
        }
    }
    private void powerSettings(){
        if(monitor==null)return;
        LinearLayout box=new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20),dp(14),dp(20),dp(8));
        TextView text=new TextView(this);
        text.setText("Both modes display live reports and save one reading per minute per channel. Balanced lets Android sleep. Continuous keeps the CPU awake while the screen is off and readings are active. It uses more battery.");
        box.addView(text);
        Switch mode=new Switch(this);
        mode.setText("Continuous monitoring");
        mode.setChecked(monitor.continuous());
        mode.setPadding(0,dp(14),0,dp(14));
        box.addView(mode);
        TextView status=new TextView(this);
        status.setText(monitor.unrestricted()?"Android battery optimization is off for Iron Maven.":
            "Android may pause network access in deep sleep. In App battery usage, allow background usage and choose Unrestricted for long cooks.");
        box.addView(status);
        ScrollView scroll=new ScrollView(this);scroll.addView(box);
        showDialog(new AlertDialog.Builder(this).setTitle("Screen-off monitoring").setView(scroll)
            .setNeutralButton("App settings",(d,w)->{
                if(monitor!=null)monitor.continuous(mode.isChecked());
                startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));
            }).setNegativeButton("Cancel",null).setPositiveButton("Save",(d,w)->{
                if(monitor!=null)monitor.continuous(mode.isChecked());
            }).create());
    }
    private void signIn(int i){
        if(!cookPage()||monitor.transition())return;
        LinearLayout box=new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(22),dp(10),dp(22),dp(8));
        TextView hint=new TextView(this);
        hint.setText(i==0?"Signing in may interrupt another ThermoMaven session. Set sends a target directly to the probe.":"Iron Maven selects the first grill named with 885, otherwise the first linked grill. Check its name before changing live settings.");
        EditText email=new EditText(this),password=new EditText(this);
        email.setHint("Email");password.setHint("Password");
        email.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        password.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        password.setSaveEnabled(false);
        Spinner region=new Spinner(this);
        region.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,
            new String[]{"US","CA","NZ","AU","GB","DE","FR","IT","ES"}));
        CheckBox save=new CheckBox(this);save.setText("Remember on this phone");save.setChecked(true);
        box.addView(hint);box.addView(email);box.addView(password);
        if(i==0)box.addView(region);
        box.addView(save);
        ScrollView scroll=new ScrollView(this);scroll.addView(box);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle(i==0?"ThermoMaven":"Traeger WiFIRE")
            .setView(scroll).setNegativeButton("Cancel",null).setPositiveButton(monitor.cooking()?"Sign in":"Use for next cook",null).create();
        if(!monitor.cooking())dialog.setTitle(i==0?"ThermoMaven account":"Traeger account");
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        showDialog(dialog);
        dialog.getButton(DialogInterface.BUTTON_POSITIVE).setOnClickListener(v->{
            if(email.getText().toString().trim().isEmpty()||password.length()==0){toast("Enter your email and password");return;}
            try{
                JSONObject creds=new JSONObject().put("email",email.getText().toString().trim())
                    .put("password",password.getText().toString()).put("region",region.getSelectedItem().toString());
                if(monitor==null||!monitor.ready){toast("Monitor starting. Try again.");return;}
                boolean cooking=monitor.cooking();
                password.setText("");dialog.dismiss();monitor.signIn(i,creds,save.isChecked());
                if(!cooking)toast("Account ready to connect when you start a cook");
            }catch(JSONException e){toast("Check sign-in details");}
        });
    }
}
