package local.sweep.monitor;

import android.app.*;
import android.content.*;

final class CookNotifications {
    static final String TIMER="timers", TARGET="food_targets", BATTERY="probe_battery",
        CRITICAL="probe_battery_critical", CONNECTION="cook_connection";
    static final int OPEN_TIMER=4, OPEN_CONNECTIONS=5;
    private final Context context;
    private final NotificationManager manager;

    CookNotifications(Context context){
        this.context=context;
        manager=context.getSystemService(NotificationManager.class);
        channel(TIMER,"Timers",NotificationManager.IMPORTANCE_HIGH);
        channel(TARGET,"Food targets",NotificationManager.IMPORTANCE_HIGH);
        channel(BATTERY,"Low probe battery",NotificationManager.IMPORTANCE_LOW);
        channel(CRITICAL,"Critical probe battery",NotificationManager.IMPORTANCE_HIGH);
        channel(CONNECTION,"Lost cook connections",NotificationManager.IMPORTANCE_HIGH);
    }
    private void channel(String id,String name,int importance){
        manager.createNotificationChannel(new NotificationChannel(id,name,importance));
    }
    void post(String channel,int id,int destination,String title,String body){
        Intent intent=new Intent(context,Main.class).setAction("local.sweep.monitor.OPEN_ALERT")
            .putExtra("alertDestination",destination);
        PendingIntent open=PendingIntent.getActivity(context,id,intent,
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification notification=new Notification.Builder(context,channel)
            .setSmallIcon(R.drawable.ic_flame)
            .setLargeIcon(android.graphics.drawable.Icon.createWithResource(context,R.drawable.iron_maven)).setContentTitle(title).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(open)
            .setAutoCancel(true).build();
        manager.notify(id,notification);
    }
    void clear(int id){manager.cancel(id);}
}
