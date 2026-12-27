package local.sweep.monitor;

import java.io.*;
import java.nio.charset.StandardCharsets;

/** MQTT 3.1.1, subscribe only. Supports fragmented stream reads and QoS 1 acknowledgments. */
final class Mqtt {
    private final OutputStream socket;
    private int next=1;
    Mqtt(OutputStream out){socket=out;}
    static DataInputStream body(DataInputStream in)throws IOException{
        int length=0;
        for(int i=0;i<4;i++){
            int b=in.readUnsignedByte();
            length|=(b&127)<<(7*i);
            if((b&128)==0){
                if(length>1048576)throw new IOException("Oversized packet");
                byte[] data=new byte[length];in.readFully(data);
                return new DataInputStream(new ByteArrayInputStream(data));
            }
        }
        throw new IOException("Invalid MQTT length");
    }
    synchronized void packet(int type,byte[] payload)throws IOException{
        ByteArrayOutputStream frame=new ByteArrayOutputStream();
        frame.write(type);
        int length=payload.length;
        do{
            int digit=length&127;length>>>=7;
            frame.write(length==0?digit:digit|128);
        }while(length!=0);
        frame.write(payload);socket.write(frame.toByteArray());socket.flush();
    }
    static void string(DataOutputStream s,String text)throws IOException{
        byte[] bytes=text.getBytes(StandardCharsets.UTF_8);
        if(bytes.length>65535)throw new IOException();
        s.writeShort(bytes.length);s.write(bytes);
    }
    void connect(String id)throws IOException{
        ByteArrayOutputStream buf=new ByteArrayOutputStream();
        DataOutputStream s=new DataOutputStream(buf);
        string(s,"MQTT");s.writeByte(4);s.writeByte(2);s.writeShort(30);string(s,id);
        packet(16,buf.toByteArray());
    }
    void subscribe(String topic,boolean qos1)throws IOException{
        ByteArrayOutputStream buf=new ByteArrayOutputStream();
        DataOutputStream s=new DataOutputStream(buf);
        s.writeShort(next++);string(s,topic);s.writeByte(qos1?1:0);
        packet(130,buf.toByteArray());
    }
}
