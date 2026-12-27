package local.sweep.monitor;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import org.json.JSONArray;

final class WidgetChart {
    private static final long WINDOW=30*60*1000L;
    private static final int WIDTH=600,HEIGHT=200;
    private static final int LEFT=2,RIGHT=WIDTH-3,TOP=2,BOTTOM=HEIGHT-3;
    private static final int[] COLORS={
        R.color.cook_widget_chamber,R.color.cook_widget_wired,R.color.cook_widget_p1,R.color.cook_widget_p2
    };

    final Bitmap bitmap;
    final int low,middle,high;

    private WidgetChart(Bitmap bitmap,int low,int high){
        this.bitmap=bitmap;
        this.low=low;
        this.high=high;
        middle=(low+high)/2;
    }

    static WidgetChart draw(Context context,JSONArray[] rows,int[] columns,long now){
        long start=now-WINDOW;
        double min=Double.POSITIVE_INFINITY,max=Double.NEGATIVE_INFINITY;
        int[] first=new int[rows.length];
        int samples=0;
        for(int i=0;i<rows.length;i++){
            JSONArray history=rows[i];
            int count=0;
            first[i]=history.length();
            for(int j=history.length()-1;j>=0;j--){
                JSONArray row=history.optJSONArray(j);
                if(row.optLong(0)<start)break;
                first[i]=j;
                double value=row.optDouble(columns[i]);
                if(!Double.isFinite(value)||row.optLong(0)>now)continue;
                min=Math.min(min,value);
                max=Math.max(max,value);
                count++;
            }
            samples=Math.max(samples,count);
        }
        if(samples<2)return null;

        int step=max-min>160?50:max-min>80?25:max-min>30?10:5;
        int low=(int)Math.floor(min/step)*step,high=(int)Math.ceil(max/step)*step;
        if(high==low)low-=step;
        if(((high-low)/step)%2!=0)high+=step;
        Bitmap bitmap=Bitmap.createBitmap(WIDTH,HEIGHT,Bitmap.Config.ARGB_8888);
        Canvas canvas=new Canvas(bitmap);
        Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
        pen.setColor(0xff393939);
        pen.setStrokeWidth(1.5f);
        for(float gridY:new float[]{TOP,(TOP+BOTTOM)/2f,BOTTOM})
            canvas.drawLine(LEFT,gridY,RIGHT,gridY,pen);

        pen.setStrokeWidth(3.5f);
        pen.setStrokeCap(Paint.Cap.ROUND);
        for(int i=0;i<rows.length;i++){
            pen.setColor(context.getColor(COLORS[i]));
            long previousTime=0;
            float previousX=0,previousY=0;
            long gap=i<2?120000:35000;
            for(int j=first[i];j<rows[i].length();j++){
                JSONArray row=rows[i].optJSONArray(j);
                long t=row.optLong(0);
                double value=row.optDouble(columns[i]);
                if(t>now||!Double.isFinite(value)){
                    previousTime=0;
                    continue;
                }
                float x=LEFT+(RIGHT-LEFT)*(t-start)/(float)WINDOW;
                float y=y(value,low,high);
                if(previousTime>0&&t-previousTime<gap)
                    canvas.drawLine(previousX,previousY,x,y,pen);
                else canvas.drawPoint(x,y,pen);
                previousTime=t;
                previousX=x;
                previousY=y;
            }
        }
        return new WidgetChart(bitmap,low,high);
    }

    private static float y(double value,int low,int high){
        return BOTTOM-(BOTTOM-TOP)*(float)((value-low)/(high-low));
    }
}
