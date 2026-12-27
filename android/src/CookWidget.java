package local.sweep.monitor;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Arrays;
import java.util.Date;
import org.json.JSONArray;

public final class CookWidget extends AppWidgetProvider {
    private static final int[] VIEWS={
        R.id.cook_widget_chamber,R.id.cook_widget_wired,R.id.cook_widget_p1,R.id.cook_widget_p2
    };
    private static final int[] TARGET_VIEWS={
        R.id.cook_widget_chamber_target,R.id.cook_widget_wired_target,
        R.id.cook_widget_p1_target,R.id.cook_widget_p2_target
    };
    private static final int[] CHANNELS={2,2,0,1};
    private static final int[] COLUMNS={2,1,1,1};
    private static final int[] TARGET_COLUMNS={4,3,3,3};
    private static final int CHART_HEIGHT_DP=124;

    // The monitor and widget receiver run on the main thread in the same process.
    // After process death, a launcher refresh requires a fresh report from the monitor.
    private static String[] displayed;
    private static JSONArray[] chartRows;
    private static WidgetChart chart;
    private static String chartUnit;
    private static long chartInterval=-1;
    private static long chartTime;

    static void publish(Context context,Readings data,long now,int status){
        publish(context,data,now,status,false);
    }
    static void publishDemo(Context context,Readings data,long now,boolean paused){
        publish(context,data,now,paused?R.string.cook_widget_demo_paused:R.string.cook_widget_demo,true);
    }
    private static void publish(Context context,Readings data,long now,int status,boolean demo){
        String[] next=new String[VIEWS.length+TARGET_VIEWS.length+1];
        Arrays.fill(next,0,VIEWS.length,context.getString(R.string.cook_widget_missing));
        Arrays.fill(next,VIEWS.length,next.length-1,context.getString(R.string.cook_widget_target_missing));
        long latest=0;
        for(int i=0;data!=null&&i<VIEWS.length;i++){
            int channel=CHANNELS[i];
            if(!data.fresh(channel,now))continue;
            JSONArray row=data.latest(channel);
            double value=row.optDouble(COLUMNS[i]);
            if(!Double.isFinite(value))continue;
            String degrees="°"+data.unit();
            next[i]=Math.round(value)+degrees;
            double target=row.optDouble(TARGET_COLUMNS[i]);
            if(Double.isFinite(target))
                next[VIEWS.length+i]=context.getString(R.string.cook_widget_target,Math.round(target)+degrees);
            latest=Math.max(latest,row.optLong(0));
        }
        next[next.length-1]=latest==0||demo?context.getString(status):context.getString(
            R.string.cook_widget_report,DateFormat.getTimeFormat(context).format(new Date(latest)));
        boolean textChanged=!Arrays.equals(next,displayed);
        displayed=next;
        JSONArray[] rows=null;
        if(latest>0){
            rows=new JSONArray[VIEWS.length];
            for(int i=0;i<rows.length;i++)rows[i]=data.history(CHANNELS[i]);
        }
        long interval=now/15000;
        boolean chartChanged=!Arrays.equals(rows,chartRows)||(rows!=null&&interval!=chartInterval);
        if(!textChanged&&!chartChanged)return;
        AppWidgetManager manager=AppWidgetManager.getInstance(context);
        int[] ids=manager.getAppWidgetIds(new ComponentName(context,CookWidget.class));
        if(chartChanged){
            chartRows=rows;
            chartInterval=interval;
            chartTime=now;
            chartUnit=rows==null?null:data.unit();
            WidgetChart previous=chart;
            chart=rows!=null&&ids.length>0?WidgetChart.draw(context,rows,COLUMNS,now):null;
            if(previous!=null||chart!=null){
                for(int id:ids)update(context,manager,id);
                return;
            }
        }
        if(textChanged&&ids.length>0)manager.partiallyUpdateAppWidget(ids,textViews(context));
    }

    private static RemoteViews textViews(Context context){
        RemoteViews views=new RemoteViews(context.getPackageName(),R.layout.cook_widget);
        if(displayed!=null){
            for(int i=0;i<VIEWS.length;i++){
                views.setTextViewText(VIEWS[i],displayed[i]);
                views.setTextViewText(TARGET_VIEWS[i],displayed[VIEWS.length+i]);
            }
            views.setTextViewText(R.id.cook_widget_status,displayed[displayed.length-1]);
        }
        return views;
    }

    private static void update(Context context,AppWidgetManager manager,int id){
        RemoteViews views=textViews(context);
        int height=manager.getAppWidgetOptions(id).getInt(
            AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,CHART_HEIGHT_DP);
        if(height>=CHART_HEIGHT_DP){
            views.setViewVisibility(R.id.cook_widget_chart_panel,View.VISIBLE);
            views.setViewVisibility(R.id.cook_widget_chart_content,chart!=null?View.VISIBLE:View.GONE);
            views.setViewVisibility(R.id.cook_widget_chart_waiting,chart!=null?View.GONE:View.VISIBLE);
            if(chart!=null){
                String degrees="°"+chartUnit;
                views.setViewVisibility(R.id.cook_widget_history_start,View.VISIBLE);
                views.setViewVisibility(R.id.cook_widget_history_end,View.VISIBLE);
                views.setTextViewText(R.id.cook_widget_axis_high,chart.high+degrees);
                views.setTextViewText(R.id.cook_widget_axis_middle,chart.middle+degrees);
                views.setTextViewText(R.id.cook_widget_axis_low,chart.low+degrees);
                views.setImageViewBitmap(R.id.cook_widget_chart,chart.bitmap);
            }
        }
        PendingIntent open=PendingIntent.getActivity(context,0,
            Intent.makeMainActivity(new ComponentName(context,Main.class)),PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.cook_widget,open);
        manager.updateAppWidget(id,views);
    }

    @Override public void onUpdate(Context context,AppWidgetManager manager,int[] ids){
        if(chart==null&&chartRows!=null)
            chart=WidgetChart.draw(context,chartRows,COLUMNS,chartTime);
        for(int id:ids)update(context,manager,id);
    }

    @Override public void onAppWidgetOptionsChanged(Context context,AppWidgetManager manager,int id,Bundle options){
        update(context,manager,id);
    }
}
