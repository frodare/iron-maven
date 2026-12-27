package local.sweep.monitor;

import android.app.*;
import android.content.*;
import android.os.Build;
import android.text.format.DateFormat;
import java.util.Date;

public final class CookTimer extends BroadcastReceiver {
    private static final String FIRE="local.sweep.monitor.TIMER_FINISHED";
    private static final int NOTIFICATION=10;

    private static SharedPreferences state(Context context){
        return context.getSharedPreferences("cook_timer",Context.MODE_PRIVATE);
    }
    static long deadline(Context context){return state(context).getLong("deadline",0);}
    static String name(Context context){return state(context).getString("name","Cook timer");}
    static boolean canScheduleExactly(Context context){
        return Build.VERSION.SDK_INT<31||context.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    private static PendingIntent alarm(Context context,long deadline){
        Intent intent=new Intent(context,CookTimer.class).setAction(FIRE).putExtra("deadline",deadline);
        return PendingIntent.getBroadcast(context,0,intent,
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    private static boolean schedule(Context context,long deadline){
        AlarmManager manager=context.getSystemService(AlarmManager.class);
        PendingIntent pending=alarm(context,deadline);
        if(canScheduleExactly(context))try{
            manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,deadline,pending);
            return true;
        }catch(SecurityException ignored){/* Access can change while scheduling. */}
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,deadline,pending);
        return false;
    }
    static boolean start(Context context,int minutes,String label){
        long deadline=System.currentTimeMillis()+minutes*60_000L;
        new CookNotifications(context).clear(NOTIFICATION);
        state(context).edit().clear().putLong("deadline",deadline)
            .putString("name",label.isEmpty()?"Cook timer":label).commit();
        return schedule(context,deadline);
    }
    static void cancel(Context context){
        state(context).edit().clear().commit();
        context.getSystemService(AlarmManager.class).cancel(alarm(context,0));
        new CookNotifications(context).clear(NOTIFICATION);
    }
    static void restore(Context context){
        long deadline=deadline(context);
        if(deadline==0||state(context).getBoolean("finished",false))return;
        if(deadline<=System.currentTimeMillis())finish(context,deadline);
        else schedule(context,deadline);
    }
    private static void finish(Context context,long expected){
        SharedPreferences prefs=state(context);
        if(expected==0||deadline(context)!=expected||prefs.getBoolean("finished",false))return;
        if(expected>System.currentTimeMillis()){schedule(context,expected);return;}
        prefs.edit().putBoolean("finished",true).commit();
        String body=System.currentTimeMillis()-expected>=60_000
            ?"Finished at "+DateFormat.getTimeFormat(context).format(new Date(expected))+"."
            :"Your cook timer is done.";
        new CookNotifications(context).post(CookNotifications.TIMER,NOTIFICATION,
            CookNotifications.OPEN_TIMER,name(context)+" finished",body);
    }
    @Override public void onReceive(Context context,Intent intent){
        if(FIRE.equals(intent.getAction()))finish(context,intent.getLongExtra("deadline",0));
        else if(Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())
                ||Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())
                ||AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(intent.getAction()))
            restore(context);
    }
}
