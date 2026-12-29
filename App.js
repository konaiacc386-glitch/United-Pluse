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
const RSS_URL="https://news.google.com/rss/search?q=Manchester+United&hl=en-GB&gl=GB&ceid=GB:en";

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

// Google Translate + MyMemory fallback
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

      setNews(parsed);

      const translated=[];

      for(let i=0;i<parsed.length;i++){
        const result=await translateArticle(parsed[i]);
        translated.push(result);

        setNews([
          ...translated,
          ...parsed.slice(i+1)
        ]);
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
        <Text style={s.section}>ကစားသမားများ</Text>
        <View style={s.card}>
          <Text style={s.cardTitle}>Manchester United Squad</Text>
          <Text style={s.muted}>
            ကစားသမားစာရင်းကို နောက်အဆင့်မှာ ချိတ်ဆက်မယ်။
          </Text>
        </View>
      </>
    );

    if(tab==="Club")return(
      <>
        <Text style={s.section}>ကျွန်ုပ်တို့၏အသင်း</Text>
        <View style={s.card}>
          <Text style={s.heroTitle}>MANCHESTER UNITED</Text>
          <Text style={s.muted}>
            Official Club News and Updates
          </Text>
        </View>
      </>
    );

    if(tab==="Admin")return(
      <>
        <Text style={s.section}>Admin Panel</Text>

        {!admin?(
          <View style={s.card}>
            <Text style={s.cardTitle}>Admin Login</Text>

            {field("PIN",pin,setPin,"Enter admin PIN")}

            <TouchableOpacity style={s.button} onPress={login}>
              <Text style={s.buttonText}>Login</Text>
            </TouchableOpacity>
          </View>
        ):(
          <>
            <View style={s.card}>
              <Text style={s.cardTitle}>
                {editing?"Edit News":"Publish News"}
              </Text>

              <Text style={s.fieldLabel}>Category</Text>

              <ScrollView horizontal>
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

              {field("Headline",title,setTitle,"News headline")}
              {field("Summary",summary,setSummary,"News summary",true)}
              {field("Source Name",sourceName,setSourceName,"BBC Sport")}
              {field("Source URL",source,setSource,"https://...")}

              <TouchableOpacity style={s.button} onPress={publish}>
                <Text style={s.buttonText}>
                  {editing?"Update News":"Publish News"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={s.cancelButton}
                onPress={resetForm}
              >
                <Text style={s.muted}>Clear Form</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={s.cancelButton}
                onPress={()=>setAdmin(false)}
              >
                <Text style={s.muted}>Logout</Text>
              </TouchableOpacity>
            </View>

            <Text style={s.section}>Published News</Text>

            {localNews.map(n=>(
              <NewsCard key={n.id} n={n}/>
            ))}
          </>
        )}
      </>
    );

    return null;
  };

  return(
    <SafeAreaView style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor={BG}/>

      <View style={s.header}>
        <View>
          <Text style={s.logo}>UNITED <Text style={{color:RED}}>PLUSE</Text></Text>
          <Text style={s.small}>MANCHESTER UNITED FAN APP</Text>
        </View>

        <TouchableOpacity
          style={s.language}
          onPress={()=>setLang(my?"en":"my")}
        >
          <Text style={s.buttonText}>
            {my?"EN":"မြန်မာ"}
          </Text>
        </TouchableOpacity>
      </View>

      {selectedArticle?(
        <View style={{flex:1}}>
          <TouchableOpacity
            style={s.backButton}
            onPress={()=>setSelectedArticle(null)}
          >
            <Text style={s.link}>← Back to News</Text>
          </TouchableOpacity>

          <WebView
            source={{uri:selectedArticle}}
            startInLoadingState
            renderLoading={()=>(
              <View style={s.webLoading}>
                <ActivityIndicator color={RED} size="large"/>
                <Text style={s.muted}>Loading article...</Text>
              </View>
            )}
            style={{flex:1,backgroundColor:BG}}
          />
        </View>
      ):(
        <>
          <ScrollView
            style={s.content}
            contentContainerStyle={{paddingBottom:25}}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={fetchNews}
                tintColor={RED}
              />
            }
          >
            {page()}
          </ScrollView>

          <View style={s.bottomNav}>
            {[
              ["Home","⌂","ပင်မ"],
              ["News","▤","သတင်း"],
              ["Matches","⚽","ပွဲစဉ်"],
              ["Players","♙","ကစားသမား"],
              ["Club","♜","အသင်း"],
              ["Admin","⚙","Admin"]
            ].map(([id,icon,label])=>(
              <TouchableOpacity
                key={id}
                style={s.navItem}
                onPress={()=>setTab(id)}
              >
                <Text style={[
                  s.navIcon,
                  tab===id&&{color:RED}
                ]}>{icon}</Text>

                <Text style={[
                  s.navText,
                  tab===id&&{color:RED}
                ]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const s=StyleSheet.create({
  container:{
    flex:1,
    backgroundColor:BG
  },
  header:{
    flexDirection:"row",
    justifyContent:"space-between",
    alignItems:"center",
    paddingHorizontal:16,
    paddingVertical:14,
    borderBottomWidth:1,
    borderBottomColor:"#292929"
  },
  logo:{
    color:"#FFFFFF",
    fontSize:22,
    fontWeight:"900",
    letterSpacing:1
  },
  small:{
    color:MUTED,
    fontSize:11,
    marginTop:5
  },
  language:{
    backgroundColor:CARD,
    paddingHorizontal:14,
    paddingVertical:9,
    borderRadius:8
  },
  content:{
    flex:1,
    paddingHorizontal:14,
    paddingTop:14
  },
  hero:{
    backgroundColor:CARD,
    padding:20,
    borderRadius:14,
    marginBottom:20,
    borderLeftWidth:4,
    borderLeftColor:RED
  },
  heroTitle:{
    color:"#FFFFFF",
    fontSize:24,
    fontWeight:"900",
    marginVertical:12
  },
  section:{
    color:"#FFFFFF",
    fontSize:20,
    fontWeight:"800",
    marginTop:10,
    marginBottom:12
  },
  card:{
    backgroundColor:CARD,
    padding:15,
    borderRadius:12,
    marginBottom:12
  },
  tag:{
    color:RED,
    fontSize:11,
    fontWeight:"800",
    marginBottom:9
  },
  burmeseTitle:{
    color:"#FFFFFF",
    fontSize:17,
    fontWeight:"800",
    lineHeight:26,
    marginBottom:8
  },
  cardTitle:{
    color:"#FFFFFF",
    fontSize:15,
    fontWeight:"700",
    lineHeight:23,
    marginBottom:10
  },
  translationBox:{
    backgroundColor:"#242424",
    padding:12,
    borderRadius:8,
    marginVertical:10
  },
  translationLabel:{
    color:RED,
    fontSize:12,
    fontWeight:"800",
    marginBottom:7
  },
  muted:{
    color:"#C5C5C5",
    fontSize:14,
    lineHeight:23
  },
  link:{
    color:"#FF5A50",
    fontWeight:"800",
    fontSize:13,
    marginTop:12
  },
  button:{
    backgroundColor:RED,
    padding:14,
    borderRadius:9,
    alignItems:"center",
    marginTop:12
  },
  buttonText:{
    color:"#FFFFFF",
    fontWeight:"800",
    fontSize:13
  },
  bottomNav:{
    flexDirection:"row",
    justifyContent:"space-around",
    alignItems:"center",
    backgroundColor:"#181818",
    borderTopWidth:1,
    borderTopColor:"#333333",
    paddingVertical:9
  },
  navItem:{
    alignItems:"center",
    flex:1
  },
  navIcon:{
    color:"#AAAAAA",
    fontSize:19
  },
  navText:{
    color:"#AAAAAA",
    fontSize:9,
    marginTop:4
  },
  rowBetween:{
    flexDirection:"row",
    justifyContent:"space-between",
    alignItems:"center"
  },
  input:{
    backgroundColor:"#252525",
    color:"#FFFFFF",
    borderRadius:8,
    padding:12,
    marginTop:6,
    fontSize:14,
    minHeight:45
  },
  fieldLabel:{
    color:"#FFFFFF",
    fontSize:13,
    fontWeight:"700",
    marginTop:8
  },
  categoryButton:{
    backgroundColor:"#333333",
    padding:10,
    borderRadius:8,
    marginRight:8,
    marginVertical:10
  },
  cancelButton:{
    padding:12,
    alignItems:"center"
  },
  actions:{
    flexDirection:"row",
    justifyContent:"space-between",
    marginTop:10
  },
  error:{
    color:"#FF7777",
    marginVertical:12
  },
  backButton:{
    padding:14,
    backgroundColor:CARD
  },
  webLoading:{
    flex:1,
    alignItems:"center",
    justifyContent:"center",
    gap:12,
    backgroundColor:BG
  }
});
