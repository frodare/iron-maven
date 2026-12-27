package local.sweep.monitor;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.DatabaseUtils;
import android.database.sqlite.SQLiteDatabase;
import android.os.Handler;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import org.json.*;

/** Named cooks store a minute-resolution chart separately from the live readings. */
final class History {
    private static final ExecutorService IO=Executors.newSingleThreadExecutor();
    private static final int DEFAULT_LIMIT=50;
    private static final long MINUTE=60_000L;
    private final Handler main;
    private final Context context;
    private final Runnable failure;
    private final long[] last={-1,-1,-1};
    private SQLiteDatabase db;

    static final class Cook {
        final long id,started;
        final String name;
        Cook(long id,long started,String name){
            this.id=id;this.started=started;this.name=name;
        }
    }
    History(Context context,Handler main,Runnable failure){
        this.context=context.getApplicationContext();this.main=main;this.failure=failure;
    }
    private SQLiteDatabase database(){
        if(db!=null)return db;
        SQLiteDatabase opened=context.openOrCreateDatabase("cook.db",0,null);
        try{
            opened.setForeignKeyConstraintsEnabled(true);
            opened.execSQL("CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY AUTOINCREMENT,"
                +"started INTEGER NOT NULL, ended INTEGER, name TEXT NOT NULL, notes TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'F')");
            opened.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS one_active_cook ON sessions((1)) WHERE ended IS NULL");
            opened.execSQL("CREATE TABLE IF NOT EXISTS samples(session INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,"
                +"channel INTEGER NOT NULL, minute INTEGER NOT NULL, reading TEXT NOT NULL, PRIMARY KEY(session,channel,minute)) WITHOUT ROWID");
            opened.execSQL("CREATE TABLE IF NOT EXISTS history_settings(capacity INTEGER NOT NULL)");
            if(opened.getVersion()==0)importEarlierReadings(opened);
            db=opened;
            return db;
        }catch(Exception e){opened.close();throw new IllegalStateException(e);}
    }
    private void importEarlierReadings(SQLiteDatabase opened)throws JSONException{
        opened.beginTransaction();
        try{
            long exists=DatabaseUtils.longForQuery(opened,
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='cook'",null);
            if(exists!=0)try(Cursor old=opened.rawQuery("SELECT channel,t,unit,rowdata FROM cook ORDER BY t",null)){
                if(old.moveToFirst()){
                    long started=old.getLong(1),ended=started;
                    ContentValues values=new ContentValues();
                    values.put("started",started);values.put("ended",started);
                    values.put("name","Earlier readings");values.put("notes","Imported from the previous rolling temperature log.");
                    long id=opened.insertOrThrow("sessions",null,values);
                    String unit="F";
                    do{
                        int channel=old.getInt(0);
                        String sourceUnit=old.getString(2);
                        if(!knownUnit(sourceUnit))continue;
                        long time=old.getLong(1);
                        JSONArray row=compact(new JSONArray(old.getString(3)),channel,sourceUnit);
                        if(row==null)continue;
                        opened.execSQL("INSERT OR IGNORE INTO samples VALUES (?,?,?,?)",
                            new Object[]{id,channel,(time-started)/MINUTE,row.toString()});
                        ended=time;
                        unit=sourceUnit;
                    }while(old.moveToNext());
                    opened.execSQL("UPDATE sessions SET ended=?,unit=? WHERE id=?",new Object[]{ended,unit,id});
                }
            }
            opened.setVersion(1);
            opened.setTransactionSuccessful();
        }finally{opened.endTransaction();}
    }
    private static boolean knownUnit(String unit){return "F".equals(unit)||"C".equals(unit);}
    private static JSONArray compact(JSONArray row,int channel,String unit){
        JSONArray result=new JSONArray().put(row.optLong(0));
        boolean measured=false;
        for(int j=1;j<(channel==2?5:4);j++){
            double value=row.optDouble(j);
            if(Double.isFinite(value)){
                if(j<=2)measured=true;
                result.put(Math.round(("C".equals(unit)?value*1.8+32:value)*10));
            }else result.put(JSONObject.NULL);
        }
        return measured?result:null;
    }
    private interface Query<T>{T run()throws Exception;}
    private <T> void query(Query<T> work,Consumer<T> done){
        IO.execute(()->{
            T result=null;
            try{database();result=work.run();}
            catch(Exception e){main.post(failure);}
            T value=result;
            main.post(()->done.accept(value));
        });
    }
    void load(Readings data,Consumer<Cook> done){
        query(()->{
            try(Cursor c=db.rawQuery("SELECT id,started,name,unit FROM sessions WHERE ended IS NULL",null)){
                if(!c.moveToFirst())return null;
                Cook cook=new Cook(c.getLong(0),c.getLong(1),c.getString(2));
                String unit=c.getString(3);
                data.setUnit(unit);
                readSamples(cook.id,unit,data,last);
                return cook;
            }
        },done);
    }
    void start(String name,String notes,Consumer<Cook> done){
        query(()->{
            long now=System.currentTimeMillis();
            ContentValues values=new ContentValues();
            values.put("started",now);values.put("name",name);values.put("notes",notes);
            long id=db.insertOrThrow("sessions",null,values);
            Arrays.fill(last,-1);
            return new Cook(id,now,name);
        },done);
    }
    void save(Cook cook,Readings data){
        String unit=data.unit();
        if(!knownUnit(unit))return;
        String[] readings=new String[3];
        long[] minutes=new long[3];
        boolean any=false;
        for(int i=0;i<3;i++){
            JSONArray row=data.latest(i);
            if(row==null||!data.online[i]||row.optLong(0)<cook.started)continue;
            long bucket=(row.optLong(0)-cook.started)/MINUTE;
            if(bucket<=last[i])continue;
            JSONArray compact=compact(row,i,unit);
            if(compact==null)continue;
            minutes[i]=last[i]=bucket;
            readings[i]=compact.toString();
            any=true;
        }
        if(!any)return;
        query(()->{
            db.beginTransaction();
            try{
                for(int i=0;i<3;i++)if(readings[i]!=null)
                    db.execSQL("INSERT OR IGNORE INTO samples VALUES (?,?,?,?)",new Object[]{cook.id,i,minutes[i],readings[i]});
                db.execSQL("UPDATE sessions SET unit=? WHERE id=?",new Object[]{unit,cook.id});
                db.setTransactionSuccessful();
                return true;
            }finally{db.endTransaction();}
        },ignored->{});
    }
    private void readSamples(long id,String unit,Readings data,long[] buckets)throws JSONException{
        try(Cursor c=db.rawQuery("SELECT channel,minute,reading FROM samples WHERE session=? ORDER BY channel,minute",
                new String[]{Long.toString(id)})){
            while(c.moveToNext()){
                int channel=c.getInt(0);
                JSONArray row=new JSONArray(c.getString(2));
                for(int j=1;j<row.length();j++)if(!row.isNull(j)){
                    double value=row.getLong(j)/10.0;
                    row.put(j,unit.equals("C")?(value-32)/1.8:value);
                }
                data.restore(channel,row);
                if(buckets!=null)buckets[channel]=c.getLong(1);
            }
        }
    }
    void finish(Cook cook,Consumer<Boolean> done){
        long now=Math.max(cook.started,System.currentTimeMillis());
        query(()->{
            db.beginTransaction();
            try{
                db.execSQL("UPDATE sessions SET ended=? WHERE id=? AND ended IS NULL",new Object[]{now,cook.id});
                prune(limit());
                db.setTransactionSuccessful();
                return true;
            }finally{db.endTransaction();}
        },done);
    }
    private int limit(){
        return (int)DatabaseUtils.longForQuery(db,
            "SELECT COALESCE((SELECT capacity FROM history_settings LIMIT 1),"+DEFAULT_LIMIT+")",null);
    }
    private void prune(int keep){
        db.execSQL("DELETE FROM sessions WHERE ended IS NOT NULL AND id IN (SELECT id FROM sessions"
            +" WHERE ended IS NOT NULL ORDER BY id DESC LIMIT -1 OFFSET ?)",new Object[]{keep});
    }
    void setLimit(int keep,Consumer<Boolean> done){
        query(()->{
            db.beginTransaction();
            try{
                db.execSQL("DELETE FROM history_settings");
                db.execSQL("INSERT INTO history_settings VALUES (?)",new Object[]{keep});
                prune(keep);
                db.setTransactionSuccessful();
                return true;
            }finally{db.endTransaction();}
        },done);
    }
    private JSONObject metadata(Cursor c)throws JSONException{
        return new JSONObject().put("id",Long.toString(c.getLong(0))).put("started",c.getLong(1))
            .put("ended",c.getLong(2)).put("name",c.getString(3));
    }
    void list(Consumer<JSONObject> done){
        query(()->{
            JSONArray cooks=new JSONArray();
            try(Cursor c=db.rawQuery("SELECT id,started,ended,name FROM sessions WHERE ended IS NOT NULL ORDER BY id DESC",null)){
                while(c.moveToNext())cooks.put(metadata(c));
            }
            return new JSONObject().put("limit",limit()).put("cooks",cooks);
        },done);
    }
    void open(String id,Consumer<JSONObject> done){
        query(()->{
            try(Cursor c=db.rawQuery("SELECT id,started,ended,name,notes,unit FROM sessions WHERE id=? AND ended IS NOT NULL",
                    new String[]{id})){
                if(!c.moveToFirst())return null;
                Readings data=new Readings();
                String unit=c.getString(5);
                data.setUnit(unit);
                readSamples(c.getLong(0),unit,data,null);
                return metadata(c).put("notes",c.getString(4)).put("unit",unit).put("rows",data.snapshot().get("rows"));
            }
        },done);
    }
    void notes(String id,String notes,Consumer<Boolean> done){
        query(()->{
            ContentValues values=new ContentValues();
            values.put("notes",notes);
            return db.update("sessions",values,"id=? AND ended IS NOT NULL",new String[]{id})>0;
        },done);
    }
    void close(){IO.execute(()->{if(db!=null)db.close();});}
}
