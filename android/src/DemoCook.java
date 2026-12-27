package local.sweep.monitor;

import android.content.Context;
import android.os.Handler;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Runs the shared simulator independently of the dashboard WebView. */
final class DemoCook {
    private final Handler main;
    private final WebView engine;
    private final Runnable changed,failed;
    private final Runnable tick=()->evaluate("cook.advance()");
    private boolean ready,closed,paused;
    private int generation;
    private long time;
    private Readings data=new Readings();
    private JSONObject dashboardFrame;

    DemoCook(Context context,Handler main,Runnable changed,Runnable failed){
        this.main=main;this.changed=changed;this.failed=failed;
        engine=new WebView(context);
        engine.getSettings().setJavaScriptEnabled(true);
        engine.getSettings().setAllowContentAccess(false);
        engine.getSettings().setAllowFileAccess(false);
        engine.getSettings().setBlockNetworkLoads(true);
        engine.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView view,String url){
                if(closed||ready)return;
                ready=true;
                evaluate("");
            }
            @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail){
                if(!closed)failed.run();
                return true;
            }
        });
    }

    void start(Context context)throws IOException{
        StringBuilder source=new StringBuilder("<script>");
        try(InputStreamReader reader=new InputStreamReader(
                context.getAssets().open("sweep/cook-simulator.js"),StandardCharsets.UTF_8)){
            char[] buffer=new char[4096];
            for(int count;(count=reader.read(buffer))!=-1;)source.append(buffer,0,count);
        }
        source.append("\nconst cook=new CookSimulator()\n</script>");
        engine.loadDataWithBaseURL(null,source.toString(),"text/html","UTF-8",null);
    }

    void command(String action,int channel,int target,String revision){
        if(!ready||closed||action==null)return;
        String quoted=JSONObject.quote(revision==null?"":revision);
        switch(action){
            case "pause":evaluate("cook.togglePause()");break;
            case "restart":evaluate("cook.reset()");break;
            case "speed":evaluate("cook.setSpeed("+target+")");break;
            case "target":evaluate("cook.setTarget("+channel+","+target+","+quoted+")");break;
            case "smoke":case "stopSmoke":case "warm":case "resume":case "shutdown":
                evaluate("cook.setMode("+JSONObject.quote(action)+","+quoted+")");break;
        }
    }

    private void evaluate(String command){
        if(closed)return;
        engine.evaluateJavascript(command+";cook.frame("+time+","+generation+")",json->{
            if(closed)return;
            try{
                JSONObject frame=new JSONObject(json);
                JSONObject snapshot=frame.getJSONObject("snapshot");
                JSONArray rows=snapshot.getJSONArray("rows");
                int nextGeneration=frame.getInt("generation");
                if(generation!=nextGeneration){
                    generation=nextGeneration;
                    data=new Readings();
                }
                JSONArray full=new JSONArray();
                for(int i=0;i<3;i++){
                    JSONArray updates=rows.getJSONArray(i);
                    for(int n=0;n<updates.length();n++)data.addDemoRow(i,updates.getJSONArray(n));
                    full.put(data.history(i));
                }
                snapshot.put("rows",full);
                dashboardFrame=frame;
                time=frame.getLong("end");
                paused=frame.getBoolean("paused");
                main.removeCallbacks(tick);
                if(!paused)main.postDelayed(tick,1000);
                changed.run();
            }catch(JSONException invalid){failed.run();}
        });
    }

    Readings data(){return data;}
    long time(){return time;}
    boolean paused(){return paused;}
    String dashboardFrame(){return dashboardFrame==null?null:dashboardFrame.toString();}

    void close(){
        closed=true;
        main.removeCallbacks(tick);
        engine.destroy();
    }
}
