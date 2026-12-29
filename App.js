
import React, {useEffect, useState, useCallback} from "react";
import {
  SafeAreaView, View, Text, ScrollView,
  TouchableOpacity, TextInput, StyleSheet,
  Alert, StatusBar, ActivityIndicator,
  RefreshControl
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {WebView} from "react-native-webview";

const RED="#DA291C";
const BG="#101010";
const CARD="#1B1B1B";
const MUTED="#A5A5A5";
const KEY="united-pluse-local-news-v2";

const RSS_URL=
  "https://news.google.com/rss/search?q=Manchester+United&hl=en-GB&gl=GB&ceid=GB:en";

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

  if(/transfer|signing|deal|loan/.test(t))
    return "Transfer News";

  if(/injury|fitness|player|rashford|bruno|sesko/.test(t))
    return "Player Update";

  if(/match|score|fixture|premier league/.test(t))
    return "Match Day";

  if(/official|club statement/.test(t))
    return "Official News";

  return "Team News";
};

// Burmese translation with two fallback services
async function translateToMyanmar(text){
  if(!text)return "";

  const q=encodeURIComponent(text.slice(0,4500));

  // First service: Google Translate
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

  // Second service: MyMemory
  try{
    const response=await fetch(
      "https://api.mymemory.translated.net/get?q="+q+"&langpair=en|my"
    );

    if(response.ok){
      const data=await response.json();
      const result=data?.responseData?.translatedText||"";

      if(data?.responseStatus===200&&result){
        return result;
      }
    }
  }catch(e){}

  return "";
}

async function translateArticle(article){
  const translatedTitle=await translateToMyanmar(article.title);

  const translatedSummary=await translateToMyanmar(
    (article.summary||"မူရင်းသတင်းကို ဖတ်ရှုပါ။").slice(0,1200)
  );

  return {
    ...article,
    translatedTitle,
    translatedSummary
  };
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

  const my=lang==="my";

  const fetchNews=useCallback(async()=>{
    setLoading(true);
    setError("");

    try{
      const response=await fetch(RSS_URL);

      if(!response.ok){
        throw new Error("News unavailable");
      }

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

      if(!parsed.length){
        throw new Error("No news");
      }

      // Show English news immediately
      setNews(parsed);

      // Translate each article into Burmese
      const translated=[];

      for(let i=0;i<parsed.length;i++){
        const result=await translateArticle(parsed[i]);
        translated.push(result);

        // Update screen as each article is translated
        setNews([...translated,...parsed.slice(i+1)]);
      }

      setNews(translated);
      setLastUpdated(new Date().toLocaleString());

    }catch(e){
      setError(
        "သတင်းရယူလို့ မရသေးပါ။ Internet ကို စစ်ဆေးပြီး ပြန်ကြိုးစားပါ။"
      );
    }finally{
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    AsyncStorage.getItem(KEY).then(v=>{
      if(v){
        try{
          setLocalNews(JSON.parse(v));
        }catch(e){}
      }
    });

    fetchNews();
  },[fetchNews]);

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
      Alert.alert(
        "လိုအပ်နေသည်",
        "ခေါင်းစဉ်နဲ့ အကျဉ်းချုပ် ထည့်ပါ။"
      );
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
      <Text style={s.tag}>
        {n.category.toUpperCase()} • {n.date}
      </Text>

      <Text style={s.burmeseTitle}>
        {my
          ?n.translatedTitle||"မြန်မာဘာသာပြန် မရရှိသေးပါ"
          :n.title}
      </Text>

      <Text style={s.cardTitle}>{n.title}</Text>

      <View style={s.translationBox}>
        <Text style={s.translationLabel}>
          မြန်မာဘာသာဖြင့် အကျဉ်းချုပ်
        </Text>

        <Text style={s.muted}>
          {n.translatedSummary||"ဘာသာပြန်ရန် မရရှိသေးပါ။"}
        </Text>
      </View>

      <Text style={s.small}>Source: {n.source}</Text>

      <Text style={s.small}>
        {n.verified
          ?"VERIFIED"
          :"REPORT — CHECK ORIGINAL SOURCE"}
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
        style={[
          s.input,
          multi&&{height:100,textAlignVertical:"top"}
        ]}
      />
    </View>
  );

  const page=()=>{
    if(tab==="Home")return(
      <>
        <View style={s.hero}>
          <Text style={s.tag}>
            MANCHESTER UNITED • EST. 1878
          </Text>

          <Text style={s.heroTitle}>
            {my
              ?"မန်ယူသတင်းအားလုံး တစ်နေရာတည်းမှာ။"
              :"Everything Manchester United, in one place."}
          </Text>

          <Text style={s.muted}>
            {my
              ?"ကမ္ဘာတစ်ဝန်းမှ မန်ယူသတင်းများ။"
              :"Manchester United news from around the world."}
          </Text>

          <TouchableOpacity style={s.button} onPress={fetchNews}>
            <Text style={s.buttonText}>↻ Refresh News</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.section}>နောက်ဆုံးရသတင်း</Text>

        {news.slice(0,5).map(n=>(
          <NewsCard key={n.id} n={n}/>
        ))}

        {loading?<ActivityIndicator color={RED}/>:null}

        {error?<Text style={s.error}>{error}</Text>:null}
      </>
    );

    if(tab==="News")return(
      <>
        <View style={s.rowBetween}>
          <Text style={s.section}>မန်ယူသတင်းများ</Text>

          <TouchableOpacity onPress={fetchNews}>
            <Text style={s.link}>↻ Refresh</Text>
          </TouchableOpacity>
        </View>

        {lastUpdated?(
          <Text style={s.small}>Updated: {lastUpdated}</Text>
        ):null}

        {loading?(
          <ActivityIndicator color={RED} size="large"/>
        ):null}

        {error?<Text style={s.error}>{error}</Text>:null}

        {news.map(n=><NewsCard key={n.id} n={n}/>)}

        {localNews.map(n=><NewsCard key={n.id} n={n}/>)}
      </>
    );

    if(tab==="Matches")return(
      <>
        <Text style={s.section}>ပွဲစဉ်များ</Text>

        <View style={s.card}>
          <Text style={s.cardTitle}>Fixtures & Results</Text>

          <Text style={s.muted}>
            ပွဲစဉ်နဲ့ Live Score ဝန်ဆောင်မှုကို နောက်အဆင့်မှာ ချိတ်ဆက်မယ်။
          </Text>
        </View>
      </>
    );

    if(tab==="Players")return(
      <>
        <Text style={s.section}>ကစားသမား Update</Text>

        <View style={s.card}>
          <Text style={s.cardTitle}>First Team</Text>
          <Text style={s.muted}>ကစားသမားသတင်းများ</Text>
        </View>
      </>
    );

    if(tab==="Club")return(
      <>
        <Text style={s.section}>THE CLUB</Text>

        <View style={s.card}>
          <Text style={s.cardTitle}>Manchester United</Text>

          <Text style={s.muted}>
            Club history • Old Trafford • Legends • Academy
          </Text>

          <TouchableOpacity
            onPress={()=>openArticle("https://www.manutd.com")}
          >
            <Text style={s.link}>manutd.com ↗</Text>
          </TouchableOpacity>
        </View>
      </>
    );

    if(tab==="Admin")return(
      <>
        {!admin?(
          <View style={s.card}>
            <Text style={s.cardTitle}>Admin Login</Text>
            <Text style={s.muted}>Demo PIN: 2468</Text>

            {field("Admin PIN",pin,setPin,"Enter PIN")}

            <TouchableOpacity style={s.button} onPress={login}>
              <Text style={s.buttonText}>Login</Text>
            </TouchableOpacity>
          </View>
        ):(
          <>
            <View style={s.rowBetween}>
              <Text style={s.section}>ADMIN DASHBOARD</Text>

              <TouchableOpacity
                onPress={()=>{
                  setAdmin(false);
                  setTab("Home");
                }}
              >
                <Text style={s.link}>Logout</Text>
              </TouchableOpacity>
            </View>

            <View style={s.card}>
              <Text style={s.cardTitle}>
                {editing?"Edit article":"Publish a news article"}
              </Text>

              <View style={s.wrap}>
                {categories.map(c=>(
                  <TouchableOpacity
                    key={c}
                    onPress={()=>setCategory(c)}
                    style={[
                      s.chip,
                      category===c&&s.chipActive
                    ]}
                  >
                    <Text style={{color:"white",fontSize:11}}>
                      {c}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {field("Headline",title,setTitle,"News headline")}

              {field(
                "Summary",
                summary,
                setSummary,
                "Write a short summary",
                true
              )}

              {field("Source name",sourceName,setSourceName,"Publisher")}

              {field("Source URL",source,setSource,"https://...")}

              <TouchableOpacity style={s.button} onPress={publish}>
                <Text style={s.buttonText}>
                  {editing?"Save changes":"Publish locally"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={resetForm}
                style={{padding:12,alignItems:"center"}}
              >
                <Text style={s.muted}>Clear form</Text>
              </TouchableOpacity>
            </View>

            <Text style={s.section}>
              MANAGE LOCAL ARTICLES ({localNews.length})
            </Text>

            {localNews.map(n=>(
              <NewsCard key={n.id} n={n}/>
            ))}
          </>
        )}
      </>
    );
  };

  const nav=[
    ["Home","⌂"],
    ["News","▤"],
    ["Matches","⚽"],
    ["Players","♟"],
    ["Club","🏟"],
    ["Admin","⚙"]
  ];

  return(
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor={BG}/>

      <View style={s.header}>
        <View>
          <Text style={s.brand}>
            UNITED <Text style={{color:RED}}>PLUSE</Text>
          </Text>

          <Text style={s.small}>THE REDS. ONE HOME.</Text>
        </View>

        <TouchableOpacity
          onPress={()=>setLang(my?"en":"my")}
          style={s.lang}
        >
          <Text style={{color:"white",fontWeight:"700"}}>
            {my?"မြန်မာ":"EN"}
          </Text>
        </TouchableOpacity>
      </View>

      {selectedArticle?(
        <View style={{flex:1}}>
          <View style={s.articleBar}>
            <TouchableOpacity
              onPress={()=>setSelectedArticle(null)}
              style={{padding:12}}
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
              "ဒီစာမျက်နှာကို ဖွင့်မရပါ။"
            )}
          />
        </View>
      ):(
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

            <Text style={s.footer}>
              UNITED PLUSE • FAN APP
            </Text>
          </ScrollView>

          <View style={s.nav}>
            {nav.map(([id,ico])=>(
              <TouchableOpacity
                key={id}
                onPress={()=>setTab(id)}
                style={s.navItem}
              >
                <Text
                  style={{
                    fontSize:18,
                    color:tab===id?RED:MUTED
                  }}
                >
                  {ico}
                </Text>

                <Text
                  style={{
                    fontSize:8,
                    color:tab===id?"white":MUTED
                  }}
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
    height:66,
    paddingHorizontal:16,
    flexDirection:"row",
    alignItems:"center",
    justifyContent:"space-between",
    borderBottomWidth:1,
    borderBottomColor:"#292929"
  },

  brand:{
    color:"white",
    fontSize:22,
    fontWeight:"900",
    letterSpacing:1
  },

  small:{
    color:MUTED,
    fontSize:9,
    marginTop:4
  },

  lang:{
    borderWidth:1,
    borderColor:"#444",
    borderRadius:18,
    padding:9
  },

  content:{
    padding:16,
    paddingBottom:30
  },

  hero:{
    backgroundColor:"#251211",
    borderColor:"#54221D",
    borderWidth:1,
    borderRadius:17,
    padding:18,
    marginBottom:22
  },

  tag:{
    color:"#FF8177",
    fontSize:9,
    fontWeight:"900",
    letterSpacing:1,
    marginBottom:8
  },

  heroTitle:{
    color:"white",
    fontSize:27,
    fontWeight:"900",
    lineHeight:34,
    marginBottom:10
  },

  section:{
    color:"white",
    fontWeight:"900",
    fontSize:14,
    marginBottom:12,
    marginTop:8
  },

  card:{
    backgroundColor:CARD,
    borderColor:"#303030",
    borderWidth:1,
    borderRadius:14,
    padding:15,
    marginBottom:13
  },

  cardTitle:{
    color:"white",
    fontSize:15,
    fontWeight:"800",
    marginBottom:8
  },

  burmeseTitle:{
    color:"white",
    fontSize:18,
    fontWeight:"900",
    lineHeight:27,
    marginBottom:10
  },

  translationBox:{
    backgroundColor:"#111",
    borderRadius:9,
    padding:11,
    marginBottom:12
  },

  translationLabel:{
    color:"#FF8177",
    fontSize:10,
    fontWeight:"900",
    marginBottom:7
  },

  muted:{
    color:"#B5B5B5",
    fontSize:12,
    lineHeight:19
  },

  footer:{
    color:"#666",
    fontSize:9,
    textAlign:"center",
    marginTop:10
  },

  nav:{
    height:65,
    backgroundColor:"#171717",
    borderTopColor:"#303030",
    borderTopWidth:1,
    flexDirection:"row",
    alignItems:"center"
  },

  navItem:{
    flex:1,
    alignItems:"center",
    gap:3
  },

  input:{
    backgroundColor:"#111",
    borderColor:"#444",
    borderWidth:1,
    borderRadius:9,
    padding:11,
    color:"white",
    fontSize:13,
    marginTop:5
  },

  fieldLabel:{
    color:"#DDD",
    fontSize:11,
    fontWeight:"700"
  },

  button:{
    backgroundColor:RED,
    borderRadius:10,
    padding:13,
    alignItems:"center",
    marginTop:12
  },

  buttonText:{
    color:"white",
    fontWeight:"900"
  },

  link:{
    color:"#FF8177",
    fontSize:11,
    marginTop:7
  },

  actions:{
    flexDirection:"row",
    justifyContent:"flex-end",
    gap:22,
    marginTop:12
  },

  rowBetween:{
    flexDirection:"row",
    justifyC
