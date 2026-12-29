import React, {useEffect, useState, useCallback} from "react";
import {
  SafeAreaView, View, Text, ScrollView,
  TouchableOpacity, TextInput, StyleSheet,
  Alert, StatusBar, ActivityIndicator,
  RefreshControl, Linking
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {WebView} from "react-native-webview";

const RED="#DA291C";
const BG="#101010";
const CARD="#1B1B1B";
const MUTED="#A5A5A5";
const KEY="united-pluse-local-news-v2";
const RSS_URL="https://news.google.com/rss/search?q=Manchester+United&hl=en-GB&gl=GB&ceid=GB:en";
const MATCH_URL="https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?limit=100";

const categories=[
  "Team News","Transfer News","Match Day",
  "Player Update","Official News"
];

const cleanText=(v="")=>v
  .replace(/<!\[CDATA\[(.*?)\]\]>/gs,"$1")
  .replace(/<[^>]*>/g," ")
  .replace(/&amp;/g,"&")
  .replace(/&quot;/g,'"')
  .replace(/&#39;/g,"'")
  .replace(/&lt;/g,"<")
  .replace(/&gt;/g,">")
  .replace(/\s+/g," ")
  .trim();

const getTag=(item,tag)=>{
  const m=item.match(
    new RegExp("<"+tag+"[^>]*>([\\s\\S]*?)</"+tag+">","i")
  );
  return m?cleanText(m[1]):"";
};

const getCategory=title=>{
  const t=title.toLowerCase();
  if(/transfer|signing|deal|loan/.test(t))return "Transfer News";
  if(/injury|fitness|player|rashford|bruno|sesko/.test(t))return "Player Update";
  if(/match|score|fixture|premier league/.test(t))return "Match Day";
  if(/official|club statement/.test(t))return "Official News";
  return "Team News";
};

async function translateToMyanmar(text){
  if(!text)return "";
  const q=encodeURIComponent(text.slice(0,4500));

  try{
    const response=await fetch(
      "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=my&dt=t&q="+q
    );
    if(response.ok){
      const data=await response.json();
      const result=Array.isArray(data?.[0])
        ?data[0].map(part=>part?.[0]||"").join("").trim()
        :"";
      if(result)return result;
    }
  }catch(e){}

  try{
    const response=await fetch(
      "https://api.mymemory.translated.net/get?q="+q+"&langpair=en|my"
    );
    if(response.ok){
      const data=await response.json();
      const result=data?.responseData?.translatedText||"";
      if(data?.responseStatus===200&&result)return result;
    }
  }catch(e){}

  return "";
}

async function translateArticle(article){
  const translatedTitle=await translateToMyanmar(article.title);
  const translatedSummary=await translateToMyanmar(
    (article.summary||"မူရင်းသတင်းကို ဖတ်ရှုပါ။").slice(0,1200)
  );
  return {...article,translatedTitle,translatedSummary};
}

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

  // Matches / Live Scores
  const [matches,setMatches]=useState([]);
  const [matchLoading,setMatchLoading]=useState(false);
  const [matchError,setMatchError]=useState("");
  const [matchUpdated,setMatchUpdated]=useState("");

  const my=lang==="my";

  const fetchNews=useCallback(async()=>{
    setLoading(true);
    setError("");

    try{
      const response=await fetch(RSS_URL);
      if(!response.ok)throw new Error("News unavailable");

      const xml=await response.text();
      const items=xml.match(/<item[\s\S]*?<\/item>/g)||[];

      const parsed=items.map((item,index)=>{
        const headline=getTag(item,"title");
        const url=getTag(item,"link");
        const date=getTag(item,"pubDate");

        return {
          id:url||"rss-"+index,
          category:getCategory(headline),
          title:headline,
          summary:getTag(item,"description")||"မူရင်းသတင်းကို ဖတ်ရှုပါ။",
          date:date?new Date(date).toLocaleString():"Date unavailable",
          source:getTag(item,"source")||"Google News",
          url,
          verified:false
        };
      }).filter(n=>n.title&&n.url);

      if(!parsed.length)throw new Error("No news");

      setNews(parsed);
      const translated=[];

      for(let i=0;i<parsed.length;i++){
        const result=await translateArticle(parsed[i]);
        translated.push(result);
        setNews([...translated,...parsed.slice(i+1)]);
      }

      setNews(translated);
      setLastUpdated(new Date().toLocaleString());
    }catch(e){
      setError("သတင်းရယူလို့ မရသေးပါ။ Internet ကို စစ်ဆေးပြီး ပြန်ကြိုးစားပါ။");
    }finally{
      setLoading(false);
    }
  },[]);

  // ESPN မှ မန်ယူပွဲစဉ်နှင့် ရလဒ်များ ရယူခြင်း
  const fetchMatches=useCallback(async()=>{
    setMatchLoading(true);
    setMatchError("");

    try{
      const response=await fetch(MATCH_URL);
      if(!response.ok)throw new Error("Match data unavailable");

      const data=await response.json();
      const events=Array.isArray(data?.events)?data.events:[];

      const unitedGames=events.filter(event=>{
        const competitors=event?.competitions?.[0]?.competitors||[];
        return competitors.some(team=>
          (team?.team?.displayName||"")
            .toLowerCase()
            .includes("manchester united")
        );
      }).map(event=>{
        const competition=event?.competitions?.[0]||{};
        const teams=competition.competitors||[];
        const home=teams.find(t=>t.homeAway==="home")||teams[0]||{};
        const away=teams.find(t=>t.homeAway==="away")||teams[1]||{};
        const status=event?.status?.type||{};

        return {
          id:event.id,
          name:event.name||"Manchester United Match",
          date:event.date||"",
          status:status.shortDetail||status.description||"Scheduled",
          state:status.state||"pre",
          homeName:home?.team?.displayName||"Home",
          awayName:away?.team?.displayName||"Away",
          homeScore:home?.score??"-",
          awayScore:away?.score??"-",
          competition:event?.season?.name||"Premier League",
          url:event?.links?.[0]?.href||""
        };
      });

      unitedGames.sort((a,b)=>new Date(a.date)-new Date(b.date));
      setMatches(unitedGames);
      setMatchUpdated(new Date().toLocaleString());

      if(!unitedGames.length){
        setMatchError("လက်ရှိစာရင်းထဲမှာ မန်ယူပွဲစဉ် မတွေ့သေးပါ။ နောက်မှ ပြန်စစ်ကြည့်ပါ။");
      }
    }catch(e){
      setMatchError("ပွဲစဉ်အချက်အလက် မရသေးပါ။ Internet စစ်ပြီး Refresh ပြန်နှိပ်ပါ။");
    }finally{
      setMatchLoading(false);
    }
  },[]);

  useEffect(()=>{
    AsyncStorage.getItem(KEY).then(v=>{
      if(v){
        try{setLocalNews(JSON.parse(v));}catch(e){}
      }
    });
    fetchNews();
    fetchMatches();
  },[fetchNews,fetchMatches]);

  const save=async items=>{
    setLocalNews(items);
    await AsyncStorage.setItem(KEY,JSON.stringify(items));
  };

  const labels={
    home:"ပင်မ",
    news:"သတင်း",
    matches:"ပွဲစဉ်",
    players:"ကစားသမား",
    club:"အသင်း",
    admin:"Admin"
  };

  const openArticle=url=>{
    if(url)setSelectedArticle(url);
  };

  const login=()=>{
    if(pin==="2468"){
      setAdmin(true);
      setPin("");
      setTab("Admin");
    }else{
      Alert.alert("Login failed","PIN မှားနေပါတယ်။");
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
      Alert.alert("လိုအပ်နေသည်","ခေါင်းစဉ်နဲ့ အကျဉ်းချုပ် ထည့်ပါ။");
      return;
    }

    const article={
      id:editing||String(Date.now()),
      category,
      title:title.trim(),
      summary:summary.trim(),
      date:new Date().toLocaleDateString(),
      source:sourceName.trim()||"Source not specified",
      url:source.trim(),
      verified:false
    };

    const translated=await translateArticle(article);
    const next=editing
      ?localNews.map(n=>n.id===editing?translated:n)
      :[translated,...localNews];

    await save(next);
    resetForm();
    Alert.alert("Saved","သတင်းကို သိမ်းပြီးပါပြီ။");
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
    Alert.alert("Delete news?","ဖျက်မှာ သေချာပါသလား။",[
      {text:"Cancel"},
      {
        text:"Delete",
        style:"destructive",
        onPress:()=>save(localNews.filter(n=>n.id!==id))
      }
    ]);
  };

  const NewsCard=({n})=>(
    <View style={s.card}>
      <Text style={s.tag}>{n.category.toUpperCase()} • {n.date}</Text>
      <Text style={s.burmeseTitle}>
        {my?n.translatedTitle||"မြန်မာဘာသာပြန် မရရှိသေးပါ":n.title}
      </Text>
      <Text style={s.cardTitle}>{n.title}</Text>

      <View style={s.translationBox}>
        <Text style={s.translationLabel}>မြန်မာဘာသာဖြင့် အကျဉ်းချုပ်</Text>
        <Text style={s.muted}>
          {n.translatedSummary||"ဘာသာပြန်ရန် မရရှိသေးပါ။"}
        </Text>
      </View>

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
    </View>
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

  // 
  const MatchCard=({m})=>(
    <View style={s.card}>
      <Text style={s.tag}>{m.competition}</Text>
      <Text style={s.matchStatus}>
        {m.state==="in"?"🔴 LIVE":m.state==="post"?"FULL TIME":m.status}
      </Text>

      <View style={s.scoreRow}>
        <View style={s.teamBox}>
          <Text style={s.teamName}>{m.homeName}</Text>
        </View>
        <Text style={s.score}>
          {m.homeScore} - {m.awayScore}
        </Text>
        <View style={s.teamBox}>
          <Text style={s.teamName}>{m.awayName}</Text>
        </View>
      </View>

      <Text style={s.small}>
        {m.date?new Date(m.date).toLocaleString():"Date unavailable"}
      </Text>

      {m.url?(
        <TouchableOpacity onPress={()=>openArticle(m.url)}>
          <Text style={s.link}>MATCH DETAILS ↗</Text>
        </TouchableOpacity>
      ):null}
    </View>
  );

  const page=()=>{
    if(selectedArticle){
      return(
        <View style={{flex:1,backgroundColor:BG}}>
          <TouchableOpacity
            style={s.backButton}
            onPress={()=>setSelectedArticle(null)}
          >
            <Text style={s.link}>← BACK</Text>
          </TouchableOpacity>
          <WebView
            source={{uri:selectedArticle}}
            style={{flex:1,backgroundColor:BG}}
            startInLoadingState
            renderLoading={()=>
              <ActivityIndicator color={RED} size="large"/>
            }
          />
        </View>
      );
    }

    if(tab==="Home"){
      return(
        <ScrollView style={s.content}>
          <Text style={s.section}>MANCHESTER UNITED</Text>
          <Text style={s.heroTitle}>UNITED PLUSE</Text>
          <Text style={s.muted}>မန်ယူပရိသတ်များအတွက် တစ်နေရာတည်း</Text>

          <View style={s.card}>
            <Text style={s.cardTitle}>နောက်ဆုံးရ သတင်းများ</Text>
            <Text style={s.muted}>
              မန်ယူအသင်းရဲ့ နောက်ဆုံးသတင်းတွေကို ဖတ်ရှုနိုင်ပါပြီ။
            </Text>
            <TouchableOpacity onPress={()=>setTab("News")}>
              <Text style={s.link}>သတင်းများ ကြည့်ရန် →</Text>
            </TouchableOpacity>
          </View>

          <View style={s.card}>
            <Text style={s.cardTitle}>ပွဲစဉ်နှင့် Live Score</Text>
            <Text style={s.muted}>
              မန်ယူပွဲစဉ်၊ ရလဒ်နဲ့ ပွဲအခြေအနေတွေ ကြည့်နိုင်ပါပြီ။
            </Text>
            <TouchableOpacity onPress={()=>{
              setTab("Matches");
              fetchMatches();
            }}>
              <Text style={s.link}>ပွဲစဉ်များ ကြည့်ရန် →</Text>
            </TouchableOpacity>
          </View>

          <Text style={s.section}>LATEST NEWS</Text>
          {[...localNews,...news].slice(0,4).map(n=>
            <NewsCard key={n.id} n={n}/>
          )}
        </ScrollView>
      );
    }

    if(tab==="News"){
      const allNews=[...localNews,...news];
      return(
        <ScrollView
          style={s.content}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={fetchNews}
              tintColor={RED}
            />
          }
        >
          <Text style={s.section}>မန်ယူသတင်းများ</Text>
          <Text style={s.small}>Last updated: {lastUpdated||"—"}</Text>

          {loading&&!allNews.length?
            <ActivityIndicator color={RED} size="large"/>
            :null}

          {error?<Text style={s.error}>{error}</Text>:null}

          {allNews.map(n=><NewsCard key={n.id} n={n}/>)}

          <TouchableOpacity style={s.mainButton} onPress={fetchNews}>
            <Text style={s.buttonText}>သတင်း ပြန်လည်ရယူရန်</Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    if(tab==="Matches"){
      return(
        <ScrollView
          style={s.content}
          refreshControl={
            <RefreshControl
              refreshing={matchLoading}
              onRefresh={fetchMatches}
              tintColor={RED}
            />
          }
        >
          <Text style={s.section}>ပွဲစဉ်များနှင့် Live Score</Text>

          <View style={s.card}>
            <Text style={s.cardTitle}>⚽ Manchester United</Text>
            <Text style={s.muted}>
              ပွဲစဉ်များ၊ ရလဒ်များနှင့် Live Score
            </Text>
            <Text style={s.small}>
              နောက်ဆုံးစစ်ဆေးချိန်: {matchUpdated||"—"}
            </Text>

            <TouchableOpacity
              style={s.mainButton}
              onPress={fetchMatches}
              disabled={matchLoading}
            >
              <Text style={s.buttonText}>
                {matchLoading?"စစ်ဆေးနေသည်...":"ပွဲစဉ်များ Refresh"}
              </Text>
            </TouchableOpacity>
          </View>

          {matchLoading&&!matches.length?
            <ActivityIndicator color={RED} size="large"/>
            :null}

          {matchError?<Text style={s.error}>{matchError}</Text>:null}

          {matches.map(m=><MatchCard key={m.id} m={m}/>)}

          <Text style={s.section}>ပွဲကြည့်ရန်</Text>

          <View style={s.card}>
            <Text style={s.cardTitle}>Official Highlights</Text>
            <Text style={s.muted}>
              မန်ယူအသင်းရဲ့ တရားဝင် YouTube Channel မှ
              ပွဲပြီး Highlights များ ကြည့်ရှုနိုင်ပါတယ်။
            </Text>
            <TouchableOpacity
              style={s.mainButton}
              onPress={()=>Linking.openURL(
                "https://www.youtube.com/@ManchesterUnited"
              )}
            >
              <Text style={s.buttonText}>YouTube Highlights ကြည့်ရန် ↗</Text>
            </TouchableOpacity>
          </View>

          <View style={s.card}>
            <Text style={s.cardTitle}>Live Match Video</Text>
            <Text style={s.muted}>
              တိုက်ရိုက်ပွဲကြည့်ရှုမှုမှာ နိုင်ငံအလိုက်
              ထုတ်လွှင့်ခွင့်နှင့် စာရင်းသွင်းမှု လိုအပ်နိုင်ပါတယ်။
              တရားဝင်ထုတ်လွှင့်သူထံမှသာ ကြည့်ရှုပါ။
            </Text>
          </View>
        </ScrollView>
      );
    }

    if(tab==="Players"){
      return(
        <ScrollView style={s.content}>
          <Text style={s.section}>ကစားသမားများ</Text>
          <View style={s.card}>
            <Text style={s.cardTitle}>Manchester United Squad</Text>
            <Text style={s.muted}>
              ကစားသမားစာရင်းကို နောက်အဆင့်မှာ ချိတ်ဆက်ပေးမယ်။
            </Text>
          </View>
        </ScrollView>
      );
    }

    if(tab==="Club"){
      return(
        <ScrollView style={s.content}>
          <Text style={s.section}>အသင်းအကြောင်း</Text>
          <View style={s.card}>
            <Text style={s.heroTitle}>MANCHESTER UNITED</Text>
            <Text style={s.muted}>
              Official Club Website
            </Text>
            <TouchableOpacity
              onPress={()=>Linking.openURL("https://www.manutd.com/")}
            >
              <Text style={s.link}>manutd.com ↗</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      );
    }

    if(tab==="Admin"){
      if(!admin){
        return(
          <ScrollView style={s.content}>
            <Text style={s.section}>Admin Login</Text>
            {field("Admin PIN",pin,setPin,"PIN")}
            <TouchableOpacity style={s.mainButton} onPress={login}>
              <Text style={s.buttonText}>Login</Text>
            </TouchableOpacity>
            <Text style={s.small}>Default PIN: 2468</Text>
          </ScrollView>
        );
      }

      return(
        <ScrollView style={s.content}>
          <Text style={s.section}>Admin Panel</Text>
          <Text style={s.fieldLabel}>Category</Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {categories.map(c=>(
              <TouchableOpacity
                key={c}
                onPress={()=>setCategory(c)}
                style={[
                  s.categoryButton,
                  category===c&&{backgroundColor:RED}
                ]}
              >
                <Text style={s.buttonText}>{c}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {field("Headline",title,setTitle,"English headline")}
          {field("Summary",summary,setSummary,"News summary",true)}
          {field("Source name",sourceName,setSourceName,"BBC / Sky Sports")}
          {field("Source URL",source,setSource,"https://...")}

          <TouchableOpacity style={s.mainButton} onPress={publish}>
            <Text style={s.buttonText}>
              {editing?"Update News":"Publish News"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.secondaryButton} onPress={resetForm}>
            <Text style={s.buttonText}>Clear Form</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={s.secondaryButton}
            onPress={()=>setAdmin(false)}
          >
            <Text style={s.buttonText}>Logout</Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    return null;
  };

  return(
    <SafeAreaView style={s.safe}>
      <StatusBar backgroundColor={BG} barStyle="light-content"/>

      <View style={s.header}>
        <View>
          <Text style={s.logo}>UNITED <Text style={{color:RED}}>PLUSE</Text></Text>
          <Text style={s.headerSub}>MANCHESTER UNITED FAN APP</Text>
        </View>
        <TouchableOpacity
          style={s.languageButton}
          onPress={()=>setLang(my?"en":"my")}
        >
          <Text style={s.buttonText}>{my?"EN":"မြန်မာ"}</Text>
        </TouchableOpacity>
      </View>

      <View style={{flex:1}}>
        {page()}
      </View>

      {!selectedArticle&&(
        <View style={s.nav}>
          {[
            ["Home","⌂"],
            ["News","▤"],
            ["Matches","⚽"],
            ["Players","♟"],
            ["Club","★"],
            ["Admin","⚙"]
          ].map(([name,icon])=>(
            <TouchableOpacity
              key={name}
              style={s.navItem}
              onPress={()=>setTab(name)}
            >
              <Text style={[
                s.navIcon,
                tab===name&&{color:RED}
              ]}>{icon}</Text>
              <Text style={[
                s.navText,
                tab===name&&{color:RED}
              ]}>{name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:BG},
  header:{
    paddingHorizontal:16,
    paddingVertical:13,
    backgroundColor:"#171717",
    flexDirection:"row",
    justifyContent:"space-between",
    alignItems:"center",
    borderBottomWidth:1,
    borderBottomColor:"#303030"
  },
  logo:{fontSize:23,fontWeight:"900",color:"#FFFFFF"},
  headerSub:{fontSize:9,color:MUTED,letterSpacing:1},
  languageButton:{
    backgroundColor:"#333333",
    paddingHorizontal:14,
    paddingVertical:9,
    borderRadius:8
  },
  content:{flex:1,padding:14},
  section:{
    color:"#FFFFFF",
    fontSize:19,
    fontWeight:"900",
    marginTop:12,
    marginBottom:12
  },
  heroTitle:{fontSize:25,fontWeight:"900",color:"#FFFFFF",marginBottom:8},
  card:{
    backgroundColor:CARD,
    padding:15,
    borderRadius:12,
    marginBottom:13,
    borderWidth:1,
    borderColor:"#303030"
  },
  cardTitle:{fontSize:17,fontWeight:"bold",color:"#FFFFFF",marginBottom:8},
  burmeseTitle:{fontSize:17,fontWeight:"bold",color:"#FFFFFF",marginBottom:8},
  muted:{fontSize:14,color:"#CCCCCC",lineHeight:23},
  tag:{fontSize:10,color:RED,fontWeight:"bold",marginBottom:8},
  small:{fontSize:11,color:MUTED,marginTop:8},
  link:{color:"#FF5147",fontWeight:"bold",marginTop:12,fontSize:13},
  translationBox:{
    backgroundColor:"#252525",
    borderRadius:8,
    padding:11,
    marginTop:8
  },
  translationLabel:{color:"#FFFFFF",fontSize:12,fontWeight:"bold",marginBottom:6},
  actions:{flexDirection:"row",justifyContent:"space-between",marginTop:12},
  input:{
    backgroundColor:"#252525",
    color:"#FFFFFF",
    padding:12,
    borderRadius:8,
    borderWidth:1,
    borderColor:"#444444",
    marginTop:7
  },
  fieldLabel:{color:"#FFFFFF",fontSize:13,fontWeight:"bold"},
  mainButton:{
    backgroundColor:RED,
    padding:14,
    borderRadius:9,
    alignItems:"center",
    marginTop:12
  },
  secondaryButton:{
    backgroundColor:"#444444",
    padding:13,
    borderRadius:9,
    alignItems:"center",
    marginTop:10
  },
  buttonText:{color:"#FFFFFF",fontWeight:"bold",fontSize:13},
  error:{color:"#FF7777",fontSize:13,marginVertical:12},
  nav:{
    flexDirection:"row",
    backgroundColor:"#191919",
    borderTopWidth:1,
    borderTopColor:"#333333",
    paddingVertical:7
  },
  navItem:{flex:1,alignItems:"center",justifyContent:"center"},
  navIcon:{fontSize:18,color:"#AAAAAA"},
  navText:{fontSize:9,color:"#AAAAAA",marginTop:3},
  matchStatus:{color:"#FF5147",fontSize:12,fontWeight:"bold",textAlign:"center"},
  scoreRow:{
    flexDirection:"row",
    alignItems:"center",
    justifyContent:"space-between",
    marginVertical:14
  },
  teamBox:{flex:1,alignItems:"center"},
  teamName:{color:"#FFFFFF",fontSize:12,fontWeight:"bold",textAlign:"center"},
  score:{color:"#FFFFFF",fontSize:23,fontWeight:"900",paddingHorizontal:8},
  backButton:{padding:12,backgroundColor:CARD},
  categoryButton:{
    backgroundColor:"#333333",
    padding:10,
    borderRadius:8,
    marginRight:8,
    marginVertical:10
  }
});
