package local.sweep.monitor;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.*;
import org.json.*;
import okhttp3.*;
import okio.ByteString;

/** One subscriber per provider. Each runs off the UI thread. */
final class Feed implements Runnable {
    interface Listener {
        void connected(Feed source,String unit);
        void status(Feed source,String status);
        void sample(Feed source,JSONObject message);
    }
    private static final OkHttpClient HTTP=new OkHttpClient.Builder()
        .retryOnConnectionFailure(false).followRedirects(false).followSslRedirects(false).connectTimeout(15,TimeUnit.SECONDS)
        .readTimeout(25,TimeUnit.SECONDS).build();
    private static final MediaType JSON=MediaType.get("application/json");
    final boolean grill;
    final Listener listener;
    final String region,domain,broker,serial=id().substring(0,16);
    private final String email;
    private String password,token="none",thing;
    private volatile boolean closed;
    volatile String deviceId,grillName;
    private final Set<Call> requests=ConcurrentHashMap.newKeySet();
    void mode(GrillMode preview,String action)throws Exception{
        if(closed||!grill||!preview.device.equals(deviceId))throw new IOException();
        api("things/"+preview.device+"/commands",new JSONObject().put("command",preview.command(action)));
    }
    void change(Setpoint preview,int target)throws Exception{
        if(closed||!preview.device.equals(deviceId)||grill!=(preview.channel>=2))throw new IOException();
        api(preview.path(),preview.body(target));
    }
    private volatile Socket socket;
    private volatile WebSocket ws;
    private Thread worker;
    Feed(boolean grill,JSONObject credentials,Listener listener) throws JSONException{
        this.grill=grill;this.listener=listener;
        region=credentials.getString("region");
        email=credentials.getString("email");
        password=credentials.getString("password");
        boolean eu=!Arrays.asList("US","CA","NZ","AU").contains(region);
        domain=eu?"thermomaven.de":"thermomaven.com";
        broker="a2ubmaqm3a642j-ats.iot."+(eu?"eu-central-1":"us-west-2")+".amazonaws.com";
    }
    // A disconnected replacement retains only the authenticated session.
    // Its old worker and sockets cannot publish into the resumed feed.
    Feed(Feed source){
        grill=source.grill;listener=source.listener;region=source.region;
        email=source.email;domain=source.domain;broker=source.broker;
        token=source.token;thing=source.thing;
        deviceId=source.deviceId;grillName=source.grillName;
    }
    void start(){worker=new Thread(this,grill?"WiFIRE":"ThermoMaven");worker.start();}
    void stop(){
        closed=true;
        // TLS close and cancellation can write to the network even during sign-in.
        new Thread(()->{
            for(Call call:requests)call.cancel();
            if(worker!=null)worker.interrupt();
            disconnect();
        },"Iron Maven disconnect").start();
    }
    private synchronized void disconnect(){
        Socket s=socket;socket=null;
        WebSocket web=ws;ws=null;
        if(web!=null)web.cancel();
        if(s!=null)try{s.close();}catch(IOException ignored){}
    }
    static String id(){return UUID.randomUUID().toString().replace("-","");}
    static byte[] bytes(String s){return s.getBytes(StandardCharsets.UTF_8);}
    static String digest(byte[] input)throws Exception{
        StringBuilder result=new StringBuilder();
        for(byte b:MessageDigest.getInstance("MD5").digest(input))result.append(String.format(Locale.ROOT,"%02x",b&255));
        return result.toString();
    }
    private byte[] fetch(Request req)throws IOException{
        Call call=HTTP.newCall(req);
        requests.add(call);
        try{
            if(closed)throw new InterruptedIOException();
            return read(call);
        }finally{requests.remove(call);}
    }
    private byte[] read(Call call)throws IOException{
        try(Response response=call.execute()){
            if(!response.isSuccessful()||response.body()==null)throw new IOException("HTTP");
            InputStream in=response.body().byteStream();
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            byte[] buf=new byte[8192];int n;
            while((n=in.read(buf))!=-1){
                if(out.size()+n>1048576)throw new IOException("Size");
                out.write(buf,0,n);
            }
            return out.toByteArray();
        }
    }
    private JSONObject api(String path,JSONObject body)throws Exception{
        if(closed)throw new InterruptedException();
        String content=body==null?"":body.toString();
        Request.Builder req=new Request.Builder();
        if(grill){
            boolean login=path.equals("tokens");
            req.url("https://"+(login?"auth-api":"mobile-iot-api")+".iot.traegergrills.io/"+path);
            if(!login)req.header("Authorization",token);
        }else{
            req.url("https://api.iot."+domain+"/app/"+path);
            Map<String,String> h=new TreeMap<>();
            h.put("x-appId","ap4060eff28137181bd");h.put("x-appVersion","1804");
            h.put("x-deviceSn",serial);h.put("x-lang","en_US");h.put("x-nonce",id());
            h.put("x-region",region);h.put("x-timestamp",String.valueOf(System.currentTimeMillis()));h.put("x-token",token);
            StringJoiner params=new StringJoiner(";");
            for(String k:h.keySet()){req.header(k,h.get(k));params.add(k+"="+h.get(k));}
            req.header("x-sign",digest(bytes("bcd4596f1bb8419a92669c8017bf25e8|"+params+(body==null?"":"|"+content))));
        }
        if(!grill||body!=null)req.post(RequestBody.create(content,JSON));
        JSONObject obj=new JSONObject(new String(fetch(req.build()),StandardCharsets.UTF_8));
        if(grill)return obj;
        if(obj.optInt("code",-1)!=0)throw new IOException("Rejected");
        return path.equals("command/send")?obj:obj.getJSONObject("data");
    }
    private void signIn()throws Exception{
        if(grill){
            token=api("tokens",new JSONObject().put("username",email).put("password",password)).getString("idToken");
            JSONArray devices=api("users/self",null).getJSONArray("things");
            for(int j=0;j<devices.length();j++){
                JSONObject d=devices.getJSONObject(j);
                boolean match=d.optString("friendlyName").contains("885");
                if(j==0||match){thing=d.getString("thingName");grillName=d.optString("friendlyName","Traeger");}
                if(match)break;
            }
            if(thing==null||!thing.matches("[A-Za-z0-9_-]+"))throw new IOException("Missing grill");
            if(grillName==null||grillName.trim().isEmpty())grillName="Traeger";
            deviceId=thing;
            listener.connected(this,null);
        }else{
            JSONObject data=api("account/login",new JSONObject().put("accountName",email)
                .put("accountPassword",digest(bytes(password))).put("deviceInfo","Iron Maven Android"));
            token=data.getString("token");
            JSONObject opts=data.optJSONObject("setting");
            String unit=opts==null?"?":opts.optString("temperatureUnit","?").toUpperCase(Locale.ROOT);
            listener.connected(this,unit.matches("[CF]")?unit:"?");
        }
    }
    public void run(){
        try{if(password!=null)signIn();}catch(Exception e){
            listener.status(this,"Sign-in failed. Check network, region and account.");return;
        }finally{password=null;}
        int delay=5;
        while(!closed){
            long started=System.currentTimeMillis();
            try{
                listener.status(this,"Connecting…");
                if(grill)grillSession();else probeSession();
            }catch(Exception ignored){
                // Never log provider responses, client certificates or signed URLs.
            }finally{disconnect();}
            if(closed)return;
            if(System.currentTimeMillis()-started>60000)delay=5;
            listener.status(this,"Disconnected. Retrying in "+delay+"s");
            try{Thread.sleep(delay*1000L);}catch(InterruptedException e){return;}
            delay=Math.min(60,delay*2);
        }
    }
    private void probeSession()throws Exception{
        JSONObject info=api("mqtt/cert/apply",null);
        HttpUrl url=HttpUrl.get(info.getString("p12Url"));
        if(!url.isHttps()||url.port()!=443||!url.username().isEmpty()||!url.password().isEmpty()
            ||!url.host().matches("file[.]iot[.]thermomaven[.](com|de)"))throw new IOException();
        byte[] cert=fetch(new Request.Builder().url(url).build());
        String sum=info.optString("p12Md5","");
        if(!sum.isEmpty()&&!digest(cert).equalsIgnoreCase(sum))throw new IOException();
        char[] pass=info.getString("p12Password").toCharArray();
        KeyStore keys=KeyStore.getInstance("PKCS12");
        keys.load(new ByteArrayInputStream(cert),pass);
        KeyManagerFactory km=KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        km.init(keys,pass);
        Arrays.fill(pass,'\0');Arrays.fill(cert,(byte)0);
        SSLContext tls=SSLContext.getInstance("TLS");tls.init(km.getKeyManagers(),null,null);
        Socket raw=new Socket();socket=raw;
        if(closed)return;
        raw.connect(new InetSocketAddress(broker,8883),15000);
        SSLSocket s=(SSLSocket)tls.getSocketFactory().createSocket(raw,broker,8883,true);
        socket=s;
        SSLParameters params=s.getSSLParameters();
        params.setEndpointIdentificationAlgorithm("HTTPS");s.setSSLParameters(params);s.setSoTimeout(45000);
        s.startHandshake();
        List<String> topics=new ArrayList<>();
        JSONArray users=info.getJSONArray("subTopics");
        for(int i=0;i<users.length();i++)if(users.getString(i).matches("app/user/[^/+#]+/sub"))topics.add(users.getString(i));
        if(topics.isEmpty())throw new IOException();
        session(s.getInputStream(),s.getOutputStream(),info.getString("clientId"),topics);
    }
    static boolean grillEndpoint(URI u){
        return "wss".equals(u.getScheme())&&u.getHost()!=null
            &&u.getHost().matches("[a-z0-9-]+[.]iot[.][a-z0-9-]+[.]amazonaws[.]com")
            &&u.getUserInfo()==null&&u.getFragment()==null&&"/mqtt".equals(u.getRawPath())
            &&(u.getPort()==-1||u.getPort()==443);
    }
    private void grillSession()throws Exception{
        String address=api("mqtt-connections",new JSONObject()).getString("signedUrl");
        if(!grillEndpoint(new URI(address)))throw new IOException();
        CountDownLatch open=new CountDownLatch(1);
        BlockingQueue<byte[]> messages=new ArrayBlockingQueue<>(128);
        WebSocketListener callbacks=new WebSocketListener(){
            public void onOpen(WebSocket w,Response response){open.countDown();}
            public void onMessage(WebSocket w,ByteString data){
                if(data.size()>1048576||!messages.offer(data.toByteArray()))w.cancel();
            }
            public void onFailure(WebSocket w,Throwable t,Response r){messages.offer(new byte[0]);open.countDown();}
            public void onClosed(WebSocket w,int code,String reason){messages.offer(new byte[0]);}
        };
        WebSocket web=HTTP.newWebSocket(new Request.Builder().url(address).header("Sec-WebSocket-Protocol","mqtt").build(),callbacks);
        ws=web;
        if(closed||!open.await(25,TimeUnit.SECONDS))throw new IOException();
        InputStream stream=new InputStream(){
            ByteArrayInputStream current=new ByteArrayInputStream(new byte[0]);
            public int read()throws IOException{
                while(current.available()==0){
                    try{
                        byte[] b=messages.poll(45,TimeUnit.SECONDS);
                        if(b==null||b.length==0)throw new EOFException();
                        current=new ByteArrayInputStream(b);
                    }catch(InterruptedException e){throw new InterruptedIOException();}
                }
                return current.read();
            }
        };
        OutputStream sink=new OutputStream(){
            public void write(int n)throws IOException{write(new byte[]{(byte)n});}
            public void write(byte[] data)throws IOException{if(!web.send(ByteString.of(data)))throw new IOException();}
        };
        session(stream,sink,id(),Collections.singletonList("prod/thing/update/"+thing));
    }
    static String findTopic(Object value){
        if(value instanceof JSONObject){
            JSONObject obj=(JSONObject)value;
            JSONArray list=obj.optJSONArray("subTopics");
            if(list!=null)for(int i=0;i<list.length();i++){
                String t=list.optString(i);
                if(t.matches("(?i)device/WT02/[^/+#]+/pub"))return t;
            }
            Iterator<String> it=obj.keys();
            while(it.hasNext()){String t=findTopic(obj.opt(it.next()));if(t!=null)return t;}
        }else if(value instanceof JSONArray){
            JSONArray a=(JSONArray)value;
            for(int i=0;i<a.length();i++){String t=findTopic(a.opt(i));if(t!=null)return t;}
        }
        return null;
    }
    private void session(InputStream stream,OutputStream out,String client,List<String> topics)throws Exception{
        DataInputStream in=new DataInputStream(grill ? stream : new BufferedInputStream(stream));
        Mqtt mqtt=new Mqtt(out);
        mqtt.connect(client);
        Timer timer=new Timer(true);
        timer.schedule(new TimerTask(){public void run(){
            try{mqtt.packet(192,new byte[0]);}catch(IOException e){cancel();}
        }},15000,15000);
        String selected=null;
        try{
            while(!closed){
                int kind=in.readUnsignedByte();
                DataInputStream p=Mqtt.body(in);
                switch(kind>>4){
                    case 2:
                        if(p.readUnsignedShort()!=0)throw new IOException();
                        for(String topic:topics)mqtt.subscribe(topic,grill);
                        listener.status(this,"Connected · waiting for reports");
                        break;
                    case 9:
                        p.readUnsignedShort();if(p.readUnsignedByte()>1)throw new IOException();
                        break;
                    case 3:
                        String topic=p.readUTF();
                        int qos=(kind>>1)&3;
                        if(qos==1)mqtt.packet(64,new byte[]{p.readByte(),p.readByte()});
                        if(qos>1)throw new IOException();
                        byte[] payload=new byte[p.available()];p.readFully(payload);
                        JSONObject msg;
                        try{msg=new JSONObject(new String(payload,StandardCharsets.UTF_8));}catch(JSONException invalid){continue;}
                        String type=msg.optString("cmdType","");
                        if(!grill&&topics.contains(topic)&&type.equals("user:device:list")&&selected==null){
                            selected=findTopic(msg.opt("cmdData"));
                            if(selected!=null){deviceId=selected.split("/")[2];mqtt.subscribe(selected,false);}
                            else listener.status(this,"No WT02 in device list");
                        }else if((kind&1)==0){
                            if(grill&&topics.contains(topic)&&thing.equals(msg.optString("thingName",thing))&&msg.has("status"))
                                listener.sample(this,msg);
                            if(!grill&&topic.equals(selected)&&type.toLowerCase(Locale.ROOT).endsWith(":status:report"))
                                listener.sample(this,msg);
                        }
                        break;
                    case 14:throw new EOFException();
                }
            }
        }finally{timer.cancel();}
    }
}
