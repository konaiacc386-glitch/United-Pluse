import React, {useEffect, useState, useCallback} from "react";
import {
  SafeAreaView, View, Text, ScrollView,
  TouchableOpacity, TextInput, StyleSheet,
  Alert, StatusBar, ActivityIndicator,
  RefreshControl
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { WebView } from "react-native-webview";

const RED="#DA291C", BG="#101010", CARD="#1B1B1B", MUTED="#A5A5A5";
const KEY="united-pluse-local-news-v2";

const RSS_URL =
  "https://news.google.com/rss/search?q=Manchester+United&hl=en-GB&gl=GB&ceid=GB:en";

const categories=[
  "Team News","Transfer News","Match Day",
  "Player Update","Official News"
];

const cleanText = (value="") =>
  value
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs,"$1")
    .replace(/<[^>]*>/g," ")
    .replace(/&amp;/g,"&")
    .replace(/&quot;/g,'"')
    .replace(/&#39;/g,"'")
    .replace(/&lt;/g,"<")
    .replace(/&gt;/g,">")
    .replace(/\s+/g," ")
    .trim();

const getTag = (item, tag) => {
  const match=item.match(
    new RegExp("<"+tag+"[^>]*>([\\s\\S]*?)</"+tag+">","i")
  );
  return match ? cleanText(match[1]) : "";
};

const getCategory = title => {
  const t=title.toLowerCase();
  if(/transfer|signing|deal|loan/.test(t)) return "Transfer News";
  if(/injury|fitness|player|rashford|bruno|sesko/.test(t)) return "Player Update";
  if(/match|score|fixture|premier league/.test(t)) return "Match Day";
  if(/official|club statement/.test(t)) return "Official News";
  return "Team News";
};

export default function App(){
  const [tab,setTab]=useState("Home");
  const [lang,setLang]=useState("my");
  const [news,setNews]=useState([]);
  const [localNews,setLocalNews]=useState([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [lastUpdated,setLastUpdated]=useState("");
  const [selectedArticle,setSelectedArticle]=useState(null);

  const [admin,setAdmin]=useState(false);
  const [pin,setPin]=useState("");
  const [category,setCategory]=useState(categories[0]);
  const [title,setTitle]=useState("");
  const [summary,setSummary]=useState("");
  const [source,setSource]=useState("");
  const [sourceName,setSourceName]=useState("");
  const [editing,setEditing]=useState(null);

  const my=lang==="my";

  const fetchNews=useCallback(async()=>{
    setLoading(true);
    setError("");

    try{
      const response=await fetch(RSS_URL);
      if(!response.ok) throw new Error("News service unavailable");

      const xml=await response.text();
      const items=xml.match(/<item[\s\S]*?<\/item>/g)||[];

      const parsed=items.map((item,index)=>{
        const headline=getTag(item,"title");
        const url=getTag(item,"link");
        const date=getTag(item,"pubDate");
        const sourceName=getTag(item,"source");
        const description=getTag(item,"description");

        return {
          id:url||"rss-"+index,
          category:getCategory(headline),
          title:headline,
          summary:description||"Open the original article to read the full report.",
          date:date ? new Date(date).toLocaleString() : "Date unavailable",
          source:sourceName||"Google News RSS",
          url,
          verified:false
        };
      }).filter(n=>n.title&&n.url);

      if(!parsed.length) throw new Error("No news found");

      setNews(parsed);
      setLastUpdated(new Date().toLocaleString());
    }catch(e){
      setError("သတင်းရယူလို့ မရသေးပါ။ Internet ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ပြန်ကြိုးစားပါ။");
    }finally{
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    AsyncStorage.getItem(KEY).then(v=>{
      if(v){
        try{setLocalNews(JSON.parse(v));}catch(e){}
      }
    });
    fetchNews();
  },[fetchNews]);

  const save=async(items)=>{
    setLocalNews(items);
    await AsyncStorage.setItem(KEY,JSON.stringify(items));
  };

  const labels=my
    ?{home:"ပင်မ",news:"သတင်း",matches:"ပွဲစဉ်",players:"ကစားသမား",club:"အသင်း",admin:"Admin"}
    :{home:"Home",news:"News",matches:"Matches",players:"Players",club:"Club",admin:"Admin"};

  const dateNow=()=>new Date().toISOString().slice(0,10);

  const login=()=>{
    if(pin==="2468"){
      setAdmin(true);
      setPin("");
      setTab("Admin");
    }else{
      Alert.alert("Login failed","Demo PIN မှားနေပါတယ်။");
    }
  };

  const resetForm=()=>{
    setTitle("");
    setSummary("");
    setSource("");
    setSourceName("");
    setEditing(null);
    setCategory(categories[0]);
  };

  const publish=async()=>{
    if(!title.trim()||!summary.trim()){
      Alert.alert("လိုအပ်နေသည်","ခေါင်းစဉ်နဲ့ သတင်းအကျဉ်း ထည့်ပါ။");
      return;
    }

    const item={
      id:editing||String(Date.now()),
      category,
      title:title.trim(),
      summary:summary.trim(),
      date:dateNow(),
      source:sourceName.trim()||"Source not specified",
      url:source.trim(),
      verified:false
    };

    const next=editing
      ?localNews.map(n=>n.id===editing?item:n)
      :[item,...localNews];

    await save(next);
    resetForm();
    Alert.alert("Saved","ဒီဖုန်းထဲမှာ သိမ်းဆည်းပြီးပါပြီ။");
  };

  const edit=n=>{
    setEditing(n.id);
    setCategory(n.category);
    setTitle(n.title);
    setSummary(n.summary);
    setSource(n.url);
    setSourceName(n.source);
    setTab("Admin");
  };

  const remove=id=>{
    Alert.alert("Delete news?","သတင်းကို ဖျက်မှာ သေချာပါသလား။",[
      {text:"Cancel"},
      {
        text:"Delete",
        style:"destructive",
        onPress:()=>save(localNews.filter(n=>n.id!==id))
      }
    ]);
  };

  const Card=({children})=><View style={s.card}>{children}</View>;

  const openArticle=url=>{
    if(url) setSelectedArticle(url);
  };

  const NewsCard=({n})=>(
    <Card>
      <Text style={s.tag}>
        {n.category.toUpperCase()} • {n.date}
      </Text>
      <Text style={s.cardTitle}>{n.title}</Text>
      <Text style={s.muted}>{n.summary}</Text>
      <Text style={s.small}>Source: {n.source}</Text>
      <Text style={s.small}>
        {n.verified?"VERIFIED":"REPORT — CHECK ORIGINAL SOURCE"}
      </Text>

      {n.url?(
        <TouchableOpacity onPress={()=>openArticle(n.url)}>
          <Text style={s.link}>READ ORIGINAL ARTICLE ↗</Text>
        </TouchableOpacity>
      ):null}

      {admin&&localNews.some(x=>x.id===n.id)?(
        <View style={s.actions}>
          <TouchableOpacity onPress={()=>edit(n)}>
            <Text style={s.link}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={()=>remove(n.id)}>
            <Text style={{color:"#FF6B6B"}}>Delete</Text>
          </TouchableOpacity>
        </View>
      ):null}
    </Card>
  );

  const field=(label,value,set,placeholder,multi=false)=>(
    <View style={{marginBottom:12}}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={set}
        placeholder={placeholder}
        placeholderTextColor="#777"
        multiline={multi}
        style={[s.input,multi&&{height:100,textAlignVertical:"top"}]}
      />
    </View>
  );

  const page=()=>{
    if(tab==="Home")return (
      <>
        <View style={s.hero}>
          <Text style={s.tag}>MANCHESTER UNITED • EST. 1878</Text>
          <Text style={s.heroTitle}>
            {my?"မန်ယူသတင်းအားလုံး တစ်နေရာတည်းမှာ။":"Everything Manchester United, in one place."}
          </Text>
          <Text style={s.muted}>
            {my?"ကမ္ဘာတစ်ဝန်းမှ မန်ယူသတင်းများ။":"Manchester United news from around the world."}
          </Text>
          <TouchableOpacity style={s.button} onPress={fetchNews}>
            <Text style={s.buttonText}>↻ Refresh News</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.section}>{my?"နောက်ဆုံးရသတင်း":"LATEST NEWS"}</Text>
        {news.slice(0,5).map(n=><NewsCard key={n.id} n={n}/>)}
        {loading?<ActivityIndicator color={RED} size="large"/>:null}
        {error?<Text style={s.error}>{error}</Text>:null}
      </>
    );

    if(tab==="News")return (
      <>
        <View style={s.rowBetween}>
          <Text style={s.section}>
            {my?"မန်ယူသတင်းများ":"MANCHESTER UNITED NEWS"}
          </Text>
          <TouchableOpacity onPress={fetchNews}>
            <Text style={s.link}>↻ Refresh</Text>
          </TouchableOpacity>
        </View>

        {lastUpdated?
          <Text style={s.small}>Updated: {lastUpdated}</Text>:null}

        {loading?<ActivityIndicator color={RED} size="large"/>:null}
        {error?<Text style={s.error}>{error}</Text>:null}

        {news.map(n=><NewsCard key={n.id} n={n}/>)}
        {localNews.map(n=><NewsCard key={n.id} n={n}/>)}
        {!loading&&!news.length&&!localNews.length?
          <Text style={s.muted}>သတင်းမရှိသေးပါ။</Text>:null}
      </>
    );

    if(tab==="Matches")return (
      <>
        <Text style={s.section}>{my?"ပွဲစဉ်များ":"MATCH CENTRE"}</Text>
        <Card>
          <Text style={s.cardTitle}>Fixtures & Results</Text>
          <Text style={s.muted}>
            ပွဲစဉ်နဲ့ Live Score အတွက် ဘောလုံးဒေတာဝန်ဆောင်မှု ချိတ်ဆက်ရန် လိုအပ်ပါသည်။
          </Text>
        </Card>
      </>
    );

    if(tab==="Players")return (
      <>
        <Text style={s.section}>{my?"ကစားသမား Update":"PLAYER UPDATES"}</Text>
        <Card>
          <Text style={s.cardTitle}>First Team</Text>
          <Text style={s.muted}>
            ကစားသမားနဲ့ ဒဏ်ရာသတင်းများကို သတင်းရင်းမြစ်ချိတ်ဆက်ပြီးမှ ဖော်ပြနိုင်ပါမယ်။
          </Text>
        </Card>
      </>
    );

    if(tab==="Club")return (
      <>
        <Text style={s.section}>THE CLUB</Text>
        <Card>
          <Text style={s.cardTitle}>Manchester United</Text>
          <Text style={s.muted}>Club history • Old Trafford • Legends • Academy</Text>
          <TouchableOpacity onPress={()=>openArticle("https://www.manutd.com")}>
            <Text style={s.link}>manutd.com ↗</Text>
          </TouchableOpacity>
        </Card>
      </>
    );

    if(tab==="Admin")return (
      <>
        {!admin?(
          <Card>
            <Text style={s.cardTitle}>Admin Login</Text>
            <Text style={s.muted}>Prototype only. Demo PIN: 2468</Text>
            {field("Admin PIN",pin,setPin,"Enter PIN")}
            <TouchableOpacity style={s.button} onPress={login}>
              <Text style={s.buttonText}>Login</Text>
            </TouchableOpacity>
          </Card>
        ):(
          <>
            <View style={s.rowBetween}>
              <Text style={s.section}>ADMIN DASHBOARD</Text>
              <TouchableOpacity onPress={()=>{setAdmin(false);setTab("Home");}}>
                <Text style={s.link}>Logout</Text>
              </TouchableOpacity>
            </View>
            <Card>
              <Text style={s.cardTitle}>{editing?"Edit article":"Publish a news article"}</Text>
              <View style={s.wrap}>
                {categories.map(c=>(
                  <TouchableOpacity
                    key={c}
                    onPress={()=>setCategory(c)}
                    style={[s.chip,category===c&&s.chipActive]}
                  >
                    <Text style={{color:"white",fontSize:11}}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {field("Headline",title,setTitle,"News headline")}
              {field("Summary",summary,setSummary,"Write a short summary",true)}
              {field("Source name",sourceName,setSourceName,"Publisher")}
              {field("Source URL",source,setSource,"https://...")}
              <TouchableOpacity style={s.button} onPress={publish}>
                <Text style={s.buttonText}>{editing?"Save changes":"Publish locally"}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={resetForm} style={{padding:12,alignItems:"center"}}>
                <Text style={s.muted}>Clear form</Text>
              </TouchableOpacity>
            </Card>
            <Text style={s.section}>MANAGE LOCAL ARTICLES ({localNews.length})</Text>
            {localNews.map(n=><NewsCard key={n.id} n={n}/>)}
          </>
        )}
      </>
    );
  };

  const nav=[
    ["Home","⌂"],["News","▤"],["Matches","⚽"],
    ["Players","♟"],["Club","🏟"],["Admin","⚙"]
  ];

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor={BG}/>
      <View style={s.header}>
        <View>
          <Text style={s.brand}>UNITED <Text style={{color:RED}}>PLUSE</Text></Text>
          <Text style={s.small}>THE REDS. ONE HOME.</Text>
        </View>
        <TouchableOpacity onPress={()=>setLang(my?"en":"my")} style={s.lang}>
          <Text style={{color:"white",fontWeight:"700"}}>{my?"မြန်မာ":"EN"}</Text>
        </TouchableOpacity>
      </View>

      {selectedArticle ? (
        <View style={{flex:1}}>
          <View style={s.articleBar}>
            <TouchableOpacity
              onPress={()=>setSelectedArticle(null)}
              style={{paddingVertical:12,paddingHorizontal:16}}
            >
              <Text style={s.link}>← BACK TO UNITED PLUSE</Text>
            </TouchableOpacity>
            <Text style={s.articleLabel}>ORIGINAL ARTICLE</Text>
          </View>

          <WebView
            source={{uri:selectedArticle}}
            style={{flex:1,backgroundColor:BG}}
            startInLoadingState
            javaScriptEnabled
            domStorageEnabled
            renderLoading={()=>(
              <View style={s.webLoading}>
                <ActivityIndicator color={RED} size="large"/>
                <Text style={s.muted}>Loading article...</Text>
              </View>
            )}
            onError={()=>Alert.alert(
              "Page error",
              "ဒီသတင်းစာမျက်နှာကို ဖွင့်မရပါ။ Back နှိပ်ပြီး နောက်တစ်ခု စမ်းကြည့်ပါ။"
            )}
          />
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={s.content}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={fetchNews}
                tintColor={RED}
              />
            }
          >
            {page()}
            <Text style={s.footer}>UNITED PLUSE • FAN APP</Text>
          </ScrollView>

          <View style={s.nav}>
            {nav.map(([id,ico])=>(
              <TouchableOpacity
                key={id}
                onPress={()=>setTab(id)}
                style={s.navItem}
              >
                <Text style={{fontSize:18,color:tab===id?RED:MUTED}}>{ico}</Text>
                <Text
                  numberOfLines={1}
                  style={{fontSize:8,color:tab===id?"white":MUTED}}
                >
                  {labels[id.toLowerCase()]||id}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:BG},
  header:{
    height:66,paddingHorizontal:16,flexDirection:"row",
    alignItems:"center",justifyContent:"space-between",
    borderBottomWidth:1,borderBottomColor:"#292929"
  },
  brand:{color:"white",fontSize:22,fontWeight:"900",letterSpacing:1},
  small:{color:MUTED,fontSize:9,marginTop:4},
  lang:{borderWidth:1,borderColor:"#444",borderRadius:18,padding:9},
  content:{padding:16,paddingBottom:30},
  hero:{
    backgroundColor:"#251211",borderColor:"#54221D",
    borderWidth:1,borderRadius:17,padding:18,marginBottom:22
  },
  tag:{
    color:"#FF8177",fontSize:9,fontWeight:"900",
    letterSpacing:1,marginBottom:8
  },
  heroTitle:{
    color:"white",fontSize:27,fontWeight:"900",
    lineHeight:34,marginBottom:10
  },
  section:{
    color:"white",fontWeight:"900",fontSize:14,
    marginBottom:12,marginTop:8
  },
  card:{
    backgroundColor:CARD,borderColor:"#303030",
    borderWidth:1,borderRadius:14,padding:15,marginBottom:13
  },
  cardTitle:{color:"white",fontSize:17,fontWeight:"800",marginBottom:8},
  muted:{color:"#B5B5B5",fontSize:12,lineHeight:19},
  footer:{color:"#666",fontSize:9,textAlign:"center",marginTop:10},
  nav:{
    height:65,backgroundColor:"#171717",
    borderTopColor:"#303030",borderTopWidth:1,
    flexDirection:"row",alignItems:"center"
  },
  navItem:{flex:1,alignItems:"center",gap:3},
  input:{
    backgroundColor:"#111",borderColor:"#444",
    borderWidth:1,borderRadius:9,padding:11,
    color:"white",fontSize:13,marginTop:5
  },
  fieldLabel:{color:"#DDD",fontSize:11,fontWeight:"700"},
  button:{
    backgroundColor:RED,borderRadius:10,
    padding:13,alignItems:"center",marginTop:12
  },
  buttonText:{color:"white",fontWeight:"900"},
  link:{color:"#FF8177",fontSize:11,marginTop:7},
  actions:{
    flexDirection:"row",justifyContent:"flex-end",
    gap:22,marginTop:12
  },
  rowBetween:{
    flexDirection:"row",justifyContent:"space-between",
    alignItems:"center"
  },
  wrap:{flexDirection:"row",flexWrap:"wrap",gap:6,marginVertical:10},
  chip:{borderWidth:1,borderColor:"#555",padding:8,borderRadius:18},
  chipActive:{backgroundColor:RED,borderColor:RED},
  error:{color:"#FF8177",fontSize:12,marginVertical:12},
  articleBar:{
    backgroundColor:"#171717",borderBottomWidth:1,
    borderBottomColor:"#303030",flexDirection:"row",
    alignItems:"center",justifyContent:"space-between"
  },
  articleLabel:{color:MUTED,fontSize:9,fontWeight:"800",paddingHorizontal:14},
  webLoading:{
    flex:1,alignItems:"center",justifyContent:"center",
    gap:12,backgroundColor:BG
  }
});import React, {useEffect, useState, useCallback} from "react";
import {
  SafeAreaView, View, Text, ScrollView,
  TouchableOpacity, TextInput, StyleSheet,
  Alert, StatusBar, ActivityIndicator,
  RefreshControl
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { WebView } from "react-native-webview";

const RED="#DA291C", BG="#101010", CARD="#1B1B1B", MUTED="#A5A5A5";
const KEY="united-pluse-local-news-v2";

const RSS_URL =
  "https://news.google.com/rss/search?q=Manchester+United&hl=en-GB&gl=GB&ceid=GB:en";

const categories=[
  "Team News","Transfer News","Match Day",
  "Player Update","Official News"
];

const cleanText = (value="") =>
  value
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs,"$1")
    .replace(/<[^>]*>/g," ")
    .replace(/&amp;/g,"&")
    .replace(/&quot;/g,'"')
    .replace(/&#39;/g,"'")
    .replace(/&lt;/g,"<")
    .replace(/&gt;/g,">")
    .replace(/\s+/g," ")
    .trim();

const getTag = (item, tag) => {
  const match=item.match(
    new RegExp("<"+tag+"[^>]*>([\\s\\S]*?)</"+tag+">","i")
  );
  return match ? cleanText(match[1]) : "";
};

const getCategory = title => {
  const t=title.toLowerCase();
  if(/transfer|signing|deal|loan/.test(t)) return "Transfer News";
  if(/injury|fitness|player|rashford|bruno|sesko/.test(t)) return "Player Update";
  if(/match|score|fixture|premier league/.test(t)) return "Match Day";
  if(/official|club statement/.test(t)) return "Official News";
  return "Team News";
};

export default function App(){
  const [tab,setTab]=useState("Home");
  const [lang,setLang]=useState("my");
  const [news,setNews]=useState([]);
  const [localNews,setLocalNews]=useState([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [lastUpdated,setLastUpdated]=useState("");
  const [selectedArticle,setSelectedArticle]=useState(null);

  const [admin,setAdmin]=useState(false);
  const [pin,setPin]=useState("");
  const [category,setCategory]=useState(categories[0]);
  const [title,setTitle]=useState("");
  const [summary,setSummary]=useState("");
  const [source,setSource]=useState("");
  const [sourceName,setSourceName]=useState("");
  const [editing,setEditing]=useState(null);

  const my=lang==="my";

  const fetchNews=useCallback(async()=>{
    setLoading(true);
    setError("");

    try{
      const response=await fetch(RSS_URL);
      if(!response.ok) throw new Error("News service unavailable");

      const xml=await response.text();
      const items=xml.match(/<item[\s\S]*?<\/item>/g)||[];

      const parsed=items.map((item,index)=>{
        const headline=getTag(item,"title");
        const url=getTag(item,"link");
        const date=getTag(item,"pubDate");
        const sourceName=getTag(item,"source");
        const description=getTag(item,"description");

        return {
          id:url||"rss-"+index,
          category:getCategory(headline),
          title:headline,
          summary:description||"Open the original article to read the full report.",
          date:date ? new Date(date).toLocaleString() : "Date unavailable",
          source:sourceName||"Google News RSS",
          url,
          verified:false
        };
      }).filter(n=>n.title&&n.url);

      if(!parsed.length) throw new Error("No news found");

      setNews(parsed);
      setLastUpdated(new Date().toLocaleString());
    }catch(e){
      setError("သတင်းရယူလို့ မရသေးပါ။ Internet ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ပြန်ကြိုးစားပါ။");
    }finally{
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    AsyncStorage.getItem(KEY).then(v=>{
      if(v){
        try{setLocalNews(JSON.parse(v));}catch(e){}
      }
    });
    fetchNews();
  },[fetchNews]);

  const save=async(items)=>{
    setLocalNews(items);
    await AsyncStorage.setItem(KEY,JSON.stringify(items));
  };

  const labels=my
    ?{home:"ပင်မ",news:"သတင်း",matches:"ပွဲစဉ်",players:"ကစားသမား",club:"အသင်း",admin:"Admin"}
    :{home:"Home",news:"News",matches:"Matches",players:"Players",club:"Club",admin:"Admin"};

  const dateNow=()=>new Date().toISOString().slice(0,10);

  const login=()=>{
    if(pin==="2468"){
      setAdmin(true);
      setPin("");
      setTab("Admin");
    }else{
      Alert.alert("Login failed","Demo PIN မှားနေပါတယ်။");
    }
  };

  const resetForm=()=>{
    setTitle("");
    setSummary("");
    setSource("");
    setSourceName("");
    setEditing(null);
    setCategory(categories[0]);
  };

  const publish=async()=>{
    if(!title.trim()||!summary.trim()){
      Alert.alert("လိုအပ်နေသည်","ခေါင်းစဉ်နဲ့ သတင်းအကျဉ်း ထည့်ပါ။");
      return;
    }

    const item={
      id:editing||String(Date.now()),
      category,
      title:title.trim(),
      summary:summary.trim(),
      date:dateNow(),
      source:sourceName.trim()||"Source not specified",
      url:source.trim(),
      verified:false
    };

    const next=editing
      ?localNews.map(n=>n.id===editing?item:n)
      :[item,...localNews];

    await save(next);
    resetForm();
    Alert.alert("Saved","ဒီဖုန်းထဲမှာ သိမ်းဆည်းပြီးပါပြီ။");
  };

  const edit=n=>{
    setEditing(n.id);
    setCategory(n.category);
    setTitle(n.title);
    setSummary(n.summary);
    setSource(n.url);
    setSourceName(n.source);
    setTab("Admin");
  };

  const remove=id=>{
    Alert.alert("Delete news?","သတင်းကို ဖျက်မှာ သေချာပါသလား။",[
      {text:"Cancel"},
      {
        text:"Delete",
        style:"destructive",
        onPress:()=>save(localNews.filter(n=>n.id!==id))
      }
    ]);
  };

  const Card=({children})=><View style={s.card}>{children}</View>;

  const openArticle=url=>{
    if(url) setSelectedArticle(url);
  };

  const NewsCard=({n})=>(
    <Card>
      <Text style={s.tag}>
        {n.category.toUpperCase()} • {n.date}
      </Text>
      <Text style={s.cardTitle}>{n.title}</Text>
      <Text style={s.muted}>{n.summary}</Text>
      <Text style={s.small}>Source: {n.source}</Text>
      <Text style={s.small}>
        {n.verified?"VERIFIED":"REPORT — CHECK ORIGINAL SOURCE"}
      </Text>

      {n.url?(
        <TouchableOpacity onPress={()=>openArticle(n.url)}>
          <Text style={s.link}>READ ORIGINAL ARTICLE ↗</Text>
        </TouchableOpacity>
      ):null}

      {admin&&localNews.some(x=>x.id===n.id)?(
        <View style={s.actions}>
          <TouchableOpacity onPress={()=>edit(n)}>
            <Text style={s.link}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={()=>remove(n.id)}>
            <Text style={{color:"#FF6B6B"}}>Delete</Text>
          </TouchableOpacity>
        </View>
      ):null}
    </Card>
  );

  const field=(label,value,set,placeholder,multi=false)=>(
    <View style={{marginBottom:12}}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={set}
        placeholder={placeholder}
        placeholderTextColor="#777"
        multiline={multi}
        style={[s.input,multi&&{height:100,textAlignVertical:"top"}]}
      />
    </View>
  );

  const page=()=>{
    if(tab==="Home")return (
      <>
        <View style={s.hero}>
          <Text style={s.tag}>MANCHESTER UNITED • EST. 1878</Text>
          <Text style={s.heroTitle}>
            {my?"မန်ယူသတင်းအားလုံး တစ်နေရာတည်းမှာ။":"Everything Manchester United, in one place."}
          </Text>
          <Text style={s.muted}>
            {my?"ကမ္ဘာတစ်ဝန်းမှ မန်ယူသတင်းများ။":"Manchester United news from around the world."}
          </Text>
          <TouchableOpacity style={s.button} onPress={fetchNews}>
            <Text style={s.buttonText}>↻ Refresh News</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.section}>{my?"နောက်ဆုံးရသတင်း":"LATEST NEWS"}</Text>
        {news.slice(0,5).map(n=><NewsCard key={n.id} n={n}/>)}
        {loading?<ActivityIndicator color={RED} size="large"/>:null}
        {error?<Text style={s.error}>{error}</Text>:null}
      </>
    );

    if(tab==="News")return (
      <>
        <View style={s.rowBetween}>
          <Text style={s.section}>
            {my?"မန်ယူသတင်းများ":"MANCHESTER UNITED NEWS"}
          </Text>
          <TouchableOpacity onPress={fetchNews}>
            <Text style={s.link}>↻ Refresh</Text>
          </TouchableOpacity>
        </View>

        {lastUpdated?
          <Text style={s.small}>Updated: {lastUpdated}</Text>:null}

        {loading?<ActivityIndicator color={RED} size="large"/>:null}
        {error?<Text style={s.error}>{error}</Text>:null}

        {news.map(n=><NewsCard key={n.id} n={n}/>)}
        {localNews.map(n=><NewsCard key={n.id} n={n}/>)}
        {!loading&&!news.length&&!localNews.length?
          <Text style={s.muted}>သတင်းမရှိသေးပါ။</Text>:null}
      </>
    );

    if(tab==="Matches")return (
      <>
        <Text style={s.section}>{my?"ပွဲစဉ်များ":"MATCH CENTRE"}</Text>
        <Card>
          <Text style={s.cardTitle}>Fixtures & Results</Text>
          <Text style={s.muted}>
            ပွဲစဉ်နဲ့ Live Score အတွက် ဘောလုံးဒေတာဝန်ဆောင်မှု ချိတ်ဆက်ရန် လိုအပ်ပါသည်။
          </Text>
        </Card>
      </>
    );

    if(tab==="Players")return (
      <>
        <Text style={s.section}>{my?"ကစားသမား Update":"PLAYER UPDATES"}</Text>
        <Card>
          <Text style={s.cardTitle}>First Team</Text>
          <Text style={s.muted}>
            ကစားသမားနဲ့ ဒဏ်ရာသတင်းများကို သတင်းရင်းမြစ်ချိတ်ဆက်ပြီးမှ ဖော်ပြနိုင်ပါမယ်။
          </Text>
        </Card>
      </>
    );

    if(tab==="Club")return (
      <>
        <Text style={s.section}>THE CLUB</Text>
        <Card>
          <Text style={s.cardTitle}>Manchester United</Text>
          <Text style={s.muted}>Club history • Old Trafford • Legends • Academy</Text>
          <TouchableOpacity onPress={()=>openArticle("https://www.manutd.com")}>
            <Text style={s.link}>manutd.com ↗</Text>
          </TouchableOpacity>
        </Card>
      </>
    );

    if(tab==="Admin")return (
      <>
        {!admin?(
          <Card>
            <Text style={s.cardTitle}>Admin Login</Text>
            <Text style={s.muted}>Prototype only. Demo PIN: 2468</Text>
            {field("Admin PIN",pin,setPin,"Enter PIN")}
            <TouchableOpacity style={s.button} onPress={login}>
              <Text style={s.buttonText}>Login</Text>
            </TouchableOpacity>
          </Card>
        ):(
          <>
            <View style={s.rowBetween}>
              <Text style={s.section}>ADMIN DASHBOARD</Text>
              <TouchableOpacity onPress={()=>{setAdmin(false);setTab("Home");}}>
                <Text style={s.link}>Logout</Text>
              </TouchableOpacity>
            </View>
            <Card>
              <Text style={s.cardTitle}>{editing?"Edit article":"Publish a news article"}</Text>
              <View style={s.wrap}>
                {categories.map(c=>(
                  <TouchableOpacity
                    key={c}
                    onPress={()=>setCategory(c)}
                    style={[s.chip,category===c&&s.chipActive]}
                  >
                    <Text style={{color:"white",fontSize:11}}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {field("Headline",title,setTitle,"News headline")}
              {field("Summary",summary,setSummary,"Write a short summary",true)}
              {field("Source name",sourceName,setSourceName,"Publisher")}
              {field("Source URL",source,setSource,"https://...")}
              <TouchableOpacity style={s.button} onPress={publish}>
                <Text style={s.buttonText}>{editing?"Save changes":"Publish locally"}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={resetForm} style={{padding:12,alignItems:"center"}}>
                <Text style={s.muted}>Clear form</Text>
              </TouchableOpacity>
            </Card>
            <Text style={s.section}>MANAGE LOCAL ARTICLES ({localNews.length})</Text>
            {localNews.map(n=><NewsCard key={n.id} n={n}/>)}
          </>
        )}
      </>
    );
  };

  const nav=[
    ["Home","⌂"],["News","▤"],["Matches","⚽"],
    ["Players","♟"],["Club","🏟"],["Admin","⚙"]
  ];

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor={BG}/>
      <View style={s.header}>
        <View>
          <Text style={s.brand}>UNITED <Text style={{color:RED}}>PLUSE</Text></Text>
          <Text style={s.small}>THE REDS. ONE HOME.</Text>
        </View>
        <TouchableOpacity onPress={()=>setLang(my?"en":"my")} style={s.lang}>
          <Text style={{color:"white",fontWeight:"700"}}>{my?"မြန်မာ":"EN"}</Text>
        </TouchableOpacity>
      </View>

      {selectedArticle ? (
        <View style={{flex:1}}>
          <View style={s.articleBar}>
            <TouchableOpacity
              onPress={()=>setSelectedArticle(null)}
              style={{paddingVertical:12,paddingHorizontal:16}}
            >
              <Text style={s.link}>← BACK TO UNITED PLUSE</Text>
            </TouchableOpacity>
            <Text style={s.articleLabel}>ORIGINAL ARTICLE</Text>
          </View>

          <WebView
            source={{uri:selectedArticle}}
            style={{flex:1,backgroundColor:BG}}
            startInLoadingState
            javaScriptEnabled
            domStorageEnabled
            renderLoading={()=>(
              <View style={s.webLoading}>
                <ActivityIndicator color={RED} size="large"/>
                <Text style={s.muted}>Loading article...</Text>
              </View>
            )}
            onError={()=>Alert.alert(
              "Page error",
              "ဒီသတင်းစာမျက်နှာကို ဖွင့်မရပါ။ Back နှိပ်ပြီး နောက်တစ်ခု စမ်းကြည့်ပါ။"
            )}
          />
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={s.content}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={fetchNews}
                tintColor={RED}
              />
            }
          >
            {page()}
            <Text style={s.footer}>UNITED PLUSE • FAN APP</Text>
          </ScrollView>

          <View style={s.nav}>
            {nav.map(([id,ico])=>(
              <TouchableOpacity
                key={id}
                onPress={()=>setTab(id)}
                style={s.navItem}
              >
                <Text style={{fontSize:18,color:tab===id?RED:MUTED}}>{ico}</Text>
                <Text
                  numberOfLines={1}
                  style={{fontSize:8,color:tab===id?"white":MUTED}}
                >
                  {labels[id.toLowerCase()]||id}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:BG},
  header:{
    height:66,paddingHorizontal:16,flexDirection:"row",
    alignItems:"center",justifyContent:"space-between",
    borderBottomWidth:1,borderBottomColor:"#292929"
  },
  brand:{color:"white",fontSize:22,fontWeight:"900",letterSpacing:1},
  small:{color:MUTED,fontSize:9,marginTop:4},
  lang:{borderWidth:1,borderColor:"#444",borderRadius:18,padding:9},
  content:{padding:16,paddingBottom:30},
  hero:{
    backgroundColor:"#251211",borderColor:"#54221D",
    borderWidth:1,borderRadius:17,padding:18,marginBottom:22
  },
  tag:{
    color:"#FF8177",fontSize:9,fontWeight:"900",
    letterSpacing:1,marginBottom:8
  },
  heroTitle:{
    color:"white",fontSize:27,fontWeight:"900",
    lineHeight:34,marginBottom:10
  },
  section:{
    color:"white",fontWeight:"900",fontSize:14,
    marginBottom:12,marginTop:8
  },
  card:{
    backgroundColor:CARD,borderColor:"#303030",
    borderWidth:1,borderRadius:14,padding:15,marginBottom:13
  },
  cardTitle:{color:"white",fontSize:17,fontWeight:"800",marginBottom:8},
  muted:{color:"#B5B5B5",fontSize:12,lineHeight:19},
  footer:{color:"#666",fontSize:9,textAlign:"center",marginTop:10},
  nav:{
    height:65,backgroundColor:"#171717",
    borderTopColor:"#303030",borderTopWidth:1,
    flexDirection:"row",alignItems:"center"
  },
  navItem:{flex:1,alignItems:"center",gap:3},
  input:{
    backgroundColor:"#111",borderColor:"#444",
    borderWidth:1,borderRadius:9,padding:11,
    color:"white",fontSize:13,marginTop:5
  },
  fieldLabel:{color:"#DDD",fontSize:11,fontWeight:"700"},
  button:{
    backgroundColor:RED,borderRadius:10,
    padding:13,alignItems:"center",marginTop:12
  },
  buttonText:{color:"white",fontWeight:"900"},
  link:{color:"#FF8177",fontSize:11,marginTop:7},
  actions:{
    flexDirection:"row",justifyContent:"flex-end",
    gap:22,marginTop:12
  },
  rowBetween:{
    flexDirection:"row",justifyContent:"space-between",
    alignItems:"center"
  },
  wrap:{flexDirection:"row",flexWrap:"wrap",gap:6,marginVertical:10},
  chip:{borderWidth:1,borderColor:"#555",padding:8,borderRadius:18},
  chipActive:{backgroundColor:RED,borderColor:RED},
  error:{color:"#FF8177",fontSize:12,marginVertical:12},
  articleBar:{
    backgroundColor:"#171717",borderBottomWidth:1,
    borderBottomColor:"#303030",flexDirection:"row",
    alignItems:"center",justifyContent:"space-between"
  },
  articleLabel:{color:MUTED,fontSize:9,fontWeight:"800",paddingHorizontal:14},
  webLoading:{
    flex:1,alignItems:"center",justifyContent:"center",
    gap:12,backgroundColor:BG
  }
});import React, {useEffect, useState, useCallback} from "react";
import {
  SafeAreaView, View, Text, ScrollView,
  TouchableOpacity, TextInput, StyleSheet,
  Alert, StatusBar, ActivityIndicator,
  RefreshControl
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { WebView } from "react-native-webview";

const RED="#DA291C", BG="#101010", CARD="#1B1B1B", MUTED="#A5A5A5";
const KEY="united-pluse-local-news-v2";

const RSS_URL =
  "https://news.google.com/rss/search?q=Manchester+United&hl=en-GB&gl=GB&ceid=GB:en";

const categories=[
  "Team News","Transfer News","Match Day",
  "Player Update","Official News"
];

const cleanText = (value="") =>
  value
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs,"$1")
    .replace(/<[^>]*>/g," ")
    .replace(/&amp;/g,"&")
    .replace(/&quot;/g,'"')
    .replace(/&#39;/g,"'")
    .replace(/&lt;/g,"<")
    .replace(/&gt;/g,">")
    .replace(/\s+/g," ")
    .trim();

const getTag = (item, tag) => {
  const match=item.match(
    new RegExp("<"+tag+"[^>]*>([\\s\\S]*?)</"+tag+">","i")
  );
  return match ? cleanText(match[1]) : "";
};

const getCategory = title => {
  const t=title.toLowerCase();
  if(/transfer|signing|deal|loan/.test(t)) return "Transfer News";
  if(/injury|fitness|player|rashford|bruno|sesko/.test(t)) return "Player Update";
  if(/match|score|fixture|premier league/.test(t)) return "Match Day";
  if(/official|club statement/.test(t)) return "Official News";
  return "Team News";
};

export default function App(){
  const [tab,setTab]=useState("Home");
  const [lang,setLang]=useState("my");
  const [news,setNews]=useState([]);
  const [localNews,setLocalNews]=useState([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [lastUpdated,setLastUpdated]=useState("");
  const [selectedArticle,setSelectedArticle]=useState(null);

  const [admin,setAdmin]=useState(false);
  const [pin,setPin]=useState("");
  const [category,setCategory]=useState(categories[0]);
  const [title,setTitle]=useState("");
  const [summary,setSummary]=useState("");
  const [source,setSource]=useState("");
  const [sourceName,setSourceName]=useState("");
  const [editing,setEditing]=useState(null);

  const my=lang==="my";

  const fetchNews=useCallback(async()=>{
    setLoading(true);
    setError("");

    try{
      const response=await fetch(RSS_URL);
      if(!response.ok) throw new Error("News service unavailable");

      const xml=await response.text();
      const items=xml.match(/<item[\s\S]*?<\/item>/g)||[];

      const parsed=items.map((item,index)=>{
        const headline=getTag(item,"title");
        const url=getTag(item,"link");
        const date=getTag(item,"pubDate");
        const sourceName=getTag(item,"source");
        const description=getTag(item,"description");

        return {
          id:url||"rss-"+index,
          category:getCategory(headline),
          title:headline,
          summary:description||"Open the original article to read the full report.",
          date:date ? new Date(date).toLocaleString() : "Date unavailable",
          source:sourceName||"Google News RSS",
          url,
          verified:false
        };
      }).filter(n=>n.title&&n.url);

      if(!parsed.length) throw new Error("No news found");

      setNews(parsed);
      setLastUpdated(new Date().toLocaleString());
    }catch(e){
      setError("သတင်းရယူလို့ မရသေးပါ။ Internet ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ပြန်ကြိုးစားပါ။");
    }finally{
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    AsyncStorage.getItem(KEY).then(v=>{
      if(v){
        try{setLocalNews(JSON.parse(v));}catch(e){}
      }
    });
    fetchNews();
  },[fetchNews]);

  const save=async(items)=>{
    setLocalNews(items);
    await AsyncStorage.setItem(KEY,JSON.stringify(items));
  };

  const labels=my
    ?{home:"ပင်မ",news:"သတင်း",matches:"ပွဲစဉ်",players:"ကစားသမား",club:"အသင်း",admin:"Admin"}
    :{home:"Home",news:"News",matches:"Matches",players:"Players",club:"Club",admin:"Admin"};

  const dateNow=()=>new Date().toISOString().slice(0,10);

  const login=()=>{
    if(pin==="2468"){
      setAdmin(true);
      setPin("");
      setTab("Admin");
    }else{
      Alert.alert("Login failed","Demo PIN မှားနေပါတယ်။");
    }
  };

  const resetForm=()=>{
    setTitle("");
    setSummary("");
    setSource("");
    setSourceName("");
    setEditing(null);
    setCategory(categories[0]);
  };

  const publish=async()=>{
    if(!title.trim()||!summary.trim()){
      Alert.alert("လိုအပ်နေသည်","ခေါင်းစဉ်နဲ့ သတင်းအကျဉ်း ထည့်ပါ။");
      return;
    }

    const item={
      id:editing||String(Date.now()),
      category,
      title:title.trim(),
      summary:summary.trim(),
      date:dateNow(),
      source:sourceName.trim()||"Source not specified",
      url:source.trim(),
      verified:false
    };

    const next=editing
      ?localNews.map(n=>n.id===editing?item:n)
      :[item,...localNews];

    await save(next);
    resetForm();
    Alert.alert("Saved","ဒီဖုန်းထဲမှာ သိမ်းဆည်းပြီးပါပြီ။");
  };

  const edit=n=>{
    setEditing(n.id);
    setCategory(n.category);
    setTitle(n.title);
    setSummary(n.summary);
    setSource(n.url);
    setSourceName(n.source);
    setTab("Admin");
  };

  const remove=id=>{
    Alert.alert("Delete news?","သတင်းကို ဖျက်မှာ သေချာပါသလား။",[
      {text:"Cancel"},
      {
        text:"Delete",
        style:"destructive",
        onPress:()=>save(localNews.filter(n=>n.id!==id))
      }
    ]);
  };

  const Card=({children})=><View style={s.card}>{children}</View>;

  const openArticle=url=>{
    if(url) setSelectedArticle(url);
  };

  const NewsCard=({n})=>(
    <Card>
      <Text style={s.tag}>
        {n.category.toUpperCase()} • {n.date}
      </Text>
      <Text style={s.cardTitle}>{n.title}</Text>
      <Text style={s.muted}>{n.summary}</Text>
      <Text style={s.small}>Source: {n.source}</Text>
      <Text style={s.small}>
        {n.verified?"VERIFIED":"REPORT — CHECK ORIGINAL SOURCE"}
      </Text>

      {n.url?(
        <TouchableOpacity onPress={()=>openArticle(n.url)}>
          <Text style={s.link}>READ ORIGINAL ARTICLE ↗</Text>
        </TouchableOpacity>
      ):null}

      {admin&&localNews.some(x=>x.id===n.id)?(
        <View style={s.actions}>
          <TouchableOpacity onPress={()=>edit(n)}>
            <Text style={s.link}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={()=>remove(n.id)}>
            <Text style={{color:"#FF6B6B"}}>Delete</Text>
          </TouchableOpacity>
        </View>
      ):null}
    </Card>
  );

  const field=(label,value,set,placeholder,multi=false)=>(
    <View style={{marginBottom:12}}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={set}
        placeholder={placeholder}
        placeholderTextColor="#777"
        multiline={multi}
        style={[s.input,multi&&{height:100,textAlignVertical:"top"}]}
      />
    </View>
  );

  const page=()=>{
    if(tab==="Home")return (
      <>
        <View style={s.hero}>
          <Text style={s.tag}>MANCHESTER UNITED • EST. 1878</Text>
          <Text style={s.heroTitle}>
            {my?"မန်ယူသတင်းအားလုံး တစ်နေရာတည်းမှာ။":"Everything Manchester United, in one place."}
          </Text>
          <Text style={s.muted}>
            {my?"ကမ္ဘာတစ်ဝန်းမှ မန်ယူသတင်းများ။":"Manchester United news from around the world."}
          </Text>
          <TouchableOpacity style={s.button} onPress={fetchNews}>
            <Text style={s.buttonText}>↻ Refresh News</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.section}>{my?"နောက်ဆုံးရသတင်း":"LATEST NEWS"}</Text>
        {news.slice(0,5).map(n=><NewsCard key={n.id} n={n}/>)}
        {loading?<ActivityIndicator color={RED} size="large"/>:null}
        {error?<Text style={s.error}>{error}</Text>:null}
      </>
    );

    if(tab==="News")return (
      <>
        <View style={s.rowBetween}>
          <Text style={s.section}>
            {my?"မန်ယူသတင်းများ":"MANCHESTER UNITED NEWS"}
          </Text>
          <TouchableOpacity onPress={fetchNews}>
            <Text style={s.link}>↻ Refresh</Text>
          </TouchableOpacity>
        </View>

        {lastUpdated?
          <Text style={s.small}>Updated: {lastUpdated}</Text>:null}

        {loading?<ActivityIndicator color={RED} size="large"/>:null}
        {error?<Text style={s.error}>{error}</Text>:null}

        {news.map(n=><NewsCard key={n.id} n={n}/>)}
        {localNews.map(n=><NewsCard key={n.id} n={n}/>)}
        {!loading&&!news.length&&!localNews.length?
          <Text style={s.muted}>သတင်းမရှိသေးပါ။</Text>:null}
      </>
    );

    if(tab==="Matches")return (
      <>
        <Text style={s.section}>{my?"ပွဲစဉ်များ":"MATCH CENTRE"}</Text>
        <Card>
          <Text style={s.cardTitle}>Fixtures & Results</Text>
          <Text style={s.muted}>
            ပွဲစဉ်နဲ့ Live Score အတွက် ဘောလုံးဒေတာဝန်ဆောင်မှု ချိတ်ဆက်ရန် လိုအပ်ပါသည်။
          </Text>
        </Card>
      </>
    );

    if(tab==="Players")return (
      <>
        <Text style={s.section}>{my?"ကစားသမား Update":"PLAYER UPDATES"}</Text>
        <Card>
          <Text style={s.cardTitle}>First Team</Text>
          <Text style={s.muted}>
            ကစားသမားနဲ့ ဒဏ်ရာသတင်းများကို သတင်းရင်းမြစ်ချိတ်ဆက်ပြီးမှ ဖော်ပြနိုင်ပါမယ်။
          </Text>
        </Card>
      </>
    );

    if(tab==="Club")return (
      <>
        <Text style={s.section}>THE CLUB</Text>
        <Card>
          <Text style={s.cardTitle}>Manchester United</Text>
          <Text style={s.muted}>Club history • Old Trafford • Legends • Academy</Text>
          <TouchableOpacity onPress={()=>openArticle("https://www.manutd.com")}>
            <Text style={s.link}>manutd.com ↗</Text>
          </TouchableOpacity>
        </Card>
      </>
    );

    if(tab==="Admin")return (
      <>
        {!admin?(
          <Card>
            <Text style={s.cardTitle}>Admin Login</Text>
            <Text style={s.muted}>Prototype only. Demo PIN: 2468</Text>
            {field("Admin PIN",pin,setPin,"Enter PIN")}
            <TouchableOpacity style={s.button} onPress={login}>
              <Text style={s.buttonText}>Login</Text>
            </TouchableOpacity>
          </Card>
        ):(
          <>
            <View style={s.rowBetween}>
              <Text style={s.section}>ADMIN DASHBOARD</Text>
              <TouchableOpacity onPress={()=>{setAdmin(false);setTab("Home");}}>
                <Text style={s.link}>Logout</Text>
              </TouchableOpacity>
            </View>
            <Card>
              <Text style={s.cardTitle}>{editing?"Edit article":"Publish a news article"}</Text>
              <View style={s.wrap}>
                {categories.map(c=>(
                  <TouchableOpacity
                    key={c}
                    onPress={()=>setCategory(c)}
                    style={[s.chip,category===c&&s.chipActive]}
                  >
                    <Text style={{color:"white",fontSize:11}}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {field("Headline",title,setTitle,"News headline")}
              {field("Summary",summary,setSummary,"Write a short summary",true)}
              {field("Source name",sourceName,setSourceName,"Publisher")}
              {field("Source URL",source,setSource,"https://...")}
              <TouchableOpacity style={s.button} onPress={publish}>
                <Text style={s.buttonText}>{editing?"Save changes":"Publish locally"}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={resetForm} style={{padding:12,alignItems:"center"}}>
                <Text style={s.muted}>Clear form</Text>
              </TouchableOpacity>
            </Card>
            <Text style={s.section}>MANAGE LOCAL ARTICLES ({localNews.length})</Text>
            {localNews.map(n=><NewsCard key={n.id} n={n}/>)}
          </>
        )}
      </>
    );
  };

  const nav=[
    ["Home","⌂"],["News","▤"],["Matches","⚽"],
    ["Players","♟"],["Club","🏟"],["Admin","⚙"]
  ];

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor={BG}/>
      <View style={s.header}>
        <View>
          <Text style={s.brand}>UNITED <Text style={{color:RED}}>PLUSE</Text></Text>
          <Text style={s.small}>THE REDS. ONE HOME.</Text>
        </View>
        <TouchableOpacity onPress={()=>setLang(my?"en":"my")} style={s.lang}>
          <Text style={{color:"white",fontWeight:"700"}}>{my?"မြန်မာ":"EN"}</Text>
        </TouchableOpacity>
      </View>

      {selectedArticle ? (
        <View style={{flex:1}}>
          <View style={s.articleBar}>
            <TouchableOpacity
              onPress={()=>setSelectedArticle(null)}
              style={{paddingVertical:12,paddingHorizontal:16}}
            >
              <Text style={s.link}>← BACK TO UNITED PLUSE</Text>
            </TouchableOpacity>
            <Text style={s.articleLabel}>ORIGINAL ARTICLE</Text>
          </View>

          <WebView
            source={{uri:selectedArticle}}
            style={{flex:1,backgroundColor:BG}}
            startInLoadingState
            javaScriptEnabled
            domStorageEnabled
            renderLoading={()=>(
              <View style={s.webLoading}>
                <ActivityIndicator color={RED} size="large"/>
                <Text style={s.muted}>Loading article...</Text>
              </View>
            )}
            onError={()=>Alert.alert(
              "Page error",
              "ဒီသတင်းစာမျက်နှာကို ဖွင့်မရပါ။ Back နှိပ်ပြီး နောက်တစ်ခု စမ်းကြည့်ပါ။"
            )}
          />
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={s.content}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={fetchNews}
                tintColor={RED}
              />
            }
          >
            {page()}
            <Text style={s.footer}>UNITED PLUSE • FAN APP</Text>
          </ScrollView>

          <View style={s.nav}>
            {nav.map(([id,ico])=>(
              <TouchableOpacity
                key={id}
                onPress={()=>setTab(id)}
                style={s.navItem}
              >
                <Text style={{fontSize:18,color:tab===id?RED:MUTED}}>{ico}</Text>
                <Text
                  numberOfLines={1}
                  style={{fontSize:8,color:tab===id?"white":MUTED}}
                >
                  {labels[id.toLowerCase()]||id}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:BG},
  header:{
    height:66,paddingHorizontal:16,flexDirection:"row",
    alignItems:"center",justifyContent:"space-between",
    borderBottomWidth:1,borderBottomColor:"#292929"
  },
  brand:{color:"white",fontSize:22,fontWeight:"900",letterSpacing:1},
  small:{color:MUTED,fontSize:9,marginTop:4},
  lang:{borderWidth:1,borderColor:"#444",borderRadius:18,padding:9},
  content:{padding:16,paddingBottom:30},
  hero:{
    backgroundColor:"#251211",borderColor:"#54221D",
    borderWidth:1,borderRadius:17,padding:18,marginBottom:22
  },
  tag:{
    color:"#FF8177",fontSize:9,fontWeight:"900",
    letterSpacing:1,marginBottom:8
  },
  heroTitle:{
    color:"white",fontSize:27,fontWeight:"900",
    lineHeight:34,marginBottom:10
  },
  section:{
    color:"white",fontWeight:"900",fontSize:14,
    marginBottom:12,marginTop:8
  },
  card:{
    backgroundColor:CARD,borderColor:"#303030",
    borderWidth:1,borderRadius:14,padding:15,marginBottom:13
  },
  cardTitle:{color:"white",fontSize:17,fontWeight:"800",marginBottom:8},
  muted:{color:"#B5B5B5",fontSize:12,lineHeight:19},
  footer:{color:"#666",fontSize:9,textAlign:"center",marginTop:10},
  nav:{
    height:65,backgroundColor:"#171717",
    borderTopColor:"#303030",borderTopWidth:1,
    flexDirection:"row",alignItems:"center"
  },
  navItem:{flex:1,alignItems:"center",gap:3},
  input:{
    backgroundColor:"#111",borderColor:"#444",
    borderWidth:1,borderRadius:9,padding:11,
    color:"white",fontSize:13,marginTop:5
  },
  fieldLabel:{color:"#DDD",fontSize:11,fontWeight:"700"},
  button:{
    backgroundColor:RED,borderRadius:10,
    padding:13,alignItems:"center",marginTop:12
  },
  buttonText:{color:"white",fontWeight:"900"},
  link:{color:"#FF8177",fontSize:11,marginTop:7},
  actions:{
    flexDirection:"row",justifyContent:"flex-end",
    gap:22,marginTop:12
  },
  rowBetween:{
    flexDirection:"row",justifyContent:"space-between",
    alignItems:"center"
  },
  wrap:{flexDirection:"row",flexWrap:"wrap",gap:6,marginVertical:10},
  chip:{borderWidth:1,borderColor:"#555",padding:8,borderRadius:18},
  chipActive:{backgroundColor:RED,borderColor:RED},
  error:{color:"#FF8177",fontSize:12,marginVertical:12},
  articleBar:{
    backgroundColor:"#171717",borderBottomWidth:1,
    borderBottomColor:"#303030",flexDirection:"row",
    alignItems:"center",justifyContent:"space-between"
  },
  articleLabel:{color:MUTED,fontSize:9,fontWeight:"800",paddingHorizontal:14},
  webLoading:{
    flex:1,alignItems:"center",justifyContent:"center",
    gap:12,backgroundColor:BG
  }
});
