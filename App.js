import React, {useEffect, useState, useCallback} from "react";
import {
  SafeAreaView,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  Linking
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {WebView} from "react-native-webview";

const RED = "#DA291C";
const BG = "#101010";
const CARD = "#1B1B1B";
const MUTED = "#A5A5A5";

const KEY = "united-pluse-local-news-v2";

const RSS_URL =
  "https://news.google.com/rss/search?q=Manchester+United&hl=en-GB&gl=GB&ceid=GB:en";

const MATCH_URL =
  "https://site.web.api.espn.com/apis/site/v2/sports/soccer/all/teams/360/schedule?fixture=true";

const categories = [
  "Team News",
  "Transfer News",
  "Match Day",
  "Player Update",
  "Official News"
];

const cleanText = (value = "") =>
  String(value)
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

const getTag = (item, tag) => {
  const match = String(item).match(
    new RegExp("<" + tag + "[^>]*>([\\s\\S]*?)</" + tag + ">", "i")
  );
  return match ? cleanText(match[1]) : "";
};

const getCategory = (title = "") => {
  const value = title.toLowerCase();

  if (/transfer|signing|deal|loan/.test(value)) {
    return "Transfer News";
  }

  if (/injury|fitness|player|rashford|bruno|sesko/.test(value)) {
    return "Player Update";
  }

  if (/match|score|fixture|premier league/.test(value)) {
    return "Match Day";
  }

  if (/official|club statement/.test(value)) {
    return "Official News";
  }

  return "Team News";
};

async function translateToMyanmar(value) {
  if (!value) return "";

  const query = encodeURIComponent(String(value).slice(0, 4500));

  try {
    const response = await fetch(
      "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=my&dt=t&q=" +
        query
    );

    if (response.ok) {
      const data = await response.json();
      const result = Array.isArray(data?.[0])
        ? data[0].map(part => part?.[0] || "").join("").trim()
        : "";

      if (result) return result;
    }
  } catch (error) {}

  try {
    const response = await fetch(
      "https://api.mymemory.translated.net/get?q=" +
        query +
        "&langpair=en|my"
    );

    if (response.ok) {
      const data = await response.json();
      const result = data?.responseData?.translatedText || "";

      if (data?.responseStatus === 200 && result) {
        return result;
      }
    }
  } catch (error) {}

  return "";
}

async function translateArticle(article) {
  const translatedTitle = await translateToMyanmar(article.title);

  const translatedSummary = await translateToMyanmar(
    (article.summary || "မူရင်းသတင်းကို ဖတ်ရှုပါ။").slice(0, 1200)
  );

  return {
    ...article,
    translatedTitle,
    translatedSummary
  };
}

export default function App() {
  const [tab, setTab] = useState("Home");
  const [lang, setLang] = useState("my");

  const [news, setNews] = useState([]);
  const [localNews, setLocalNews] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const [selectedArticle, setSelectedArticle] = useState(null);

  const [admin, setAdmin] = useState(false);
  const [pin, setPin] = useState("");
  const [category, setCategory] = useState(categories[0]);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [source, setSource] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [editing, setEditing] = useState(null);

  const [matches, setMatches] = useState([]);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState("");
  const [matchUpdated, setMatchUpdated] = useState("");

  const my = lang === "my";

  const fetchNews = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(RSS_URL);

      if (!response.ok) {
        throw new Error("News unavailable");
      }

      const xml = await response.text();
      const items = xml.match(/<item[\s\S]*?<\/item>/g) || [];

      const parsed = items
        .map((item, index) => {
          const headline = getTag(item, "title");
          const url = getTag(item, "link");
          const date = getTag(item, "pubDate");

          return {
            id: url || "rss-" + index,
            category: getCategory(headline),
            title: headline,
            summary: getTag(item, "description") || "မူရင်းသတင်းကို ဖတ်ရှုပါ။",
            date: date ? new Date(date).toLocaleString() : "Date unavailable",
            source: getTag(item, "source") || "Google News",
            url,
            verified: false
          };
        })
        .filter(item => item.title && item.url);

      if (!parsed.length) {
        throw new Error("No news");
      }

      setNews(parsed);

      const translated = [];

      for (let i = 0; i < parsed.length; i++) {
        const result = await translateArticle(parsed[i]);
        translated.push(result);

        setNews([
          ...translated,
          ...parsed.slice(i + 1)
        ]);
      }

      setNews(translated);
      setLastUpdated(new Date().toLocaleString());
    } catch (error) {
      setError(
        "သတင်းရယူလို့ မရသေးပါ။ Internet ကို စစ်ဆေးပြီး ပြန်ကြိုးစားပါ။"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMatches = useCallback(async () => {
    setMatchLoading(true);
    setMatchError("");

    try {
      const response = await fetch(MATCH_URL);

      if (!response.ok) {
        throw new Error("Match data unavailable");
      }

      const data = await response.json();

      const events = Array.isArray(data?.events)
        ? data.events
        : [];

      const unitedGames = events
        .filter(event => {
          const competitors =
            event?.competitions?.[0]?.competitors || [];

          return competitors.some(team => {
            const teamName =
              team?.team?.displayName ||
              team?.team?.name ||
              "";

            return teamName.toLowerCase().includes("manchester united");
          });
        })
        .map(event => {
          const competition = event?.competitions?.[0] || {};
          const teams = Array.isArray(competition.competitors)
            ? competition.competitors
            : [];

          const home =
            teams.find(team => team?.homeAway === "home") ||
            teams[0] ||
            {};

          const away =
            teams.find(team => team?.homeAway === "away") ||
            teams[1] ||
            {};

          const status = event?.status?.type || {};

          return {
            id: String(event?.id || Math.random()),
            date: event?.date || "",
            status: status.shortDetail || status.description || "Scheduled",
            state: status.state || "pre",
            homeName:
              home?.team?.displayName ||
              home?.team?.name ||
              "Home",
            awayName:
              away?.team?.displayName ||
              away?.team?.name ||
              "Away",
            homeScore: home?.score ?? "-",
            awayScore: away?.score ?? "-",
            competition:
              event?.season?.name ||
              competition?.name ||
              "Football",
            url: event?.links?.[0]?.href || ""
          };
        });

      unitedGames.sort((a, b) => {
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      });

      setMatches(unitedGames);
      setMatchUpdated(new Date().toLocaleString());

      if (!unitedGames.length) {
        setMatchError(
          "မန်ယူပွဲစဉ် မတွေ့သေးပါ။ နောက်မှ ပြန်စစ်ကြည့်ပါ။"
        );
      }
    } catch (error) {
      setMatchError(
        "ပွဲစဉ်အချက်အလက် မရသေးပါ။ Internet စစ်ပြီး Refresh ပြန်နှိပ်ပါ။"
      );
    } finally {
      setMatchLoading(false);
    }
  }, []);
    useEffect(() => {
    let active = true;

    const loadLocalNews = async () => {
      try {
        const saved = await AsyncStorage.getItem(KEY);
        if (active && saved) {
          const parsed = JSON.parse(saved);
          setLocalNews(Array.isArray(parsed) ? parsed : []);
        }
      } catch (error) {
        console.log("Local news error:", error);
      }
    };

    loadLocalNews();
    fetchNews();
    fetchMatches();

    return () => {
      active = false;
    };
  }, [fetchNews, fetchMatches]);

  const saveLocalNews = async (items) => {
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(items));
      setLocalNews(items);
    } catch (error) {
      Alert.alert("Error", "သိမ်းဆည်းလို့ မရပါ။");
    }
  };

  const openArticle = (article) => {
    if (article && article.url) {
      setSelectedArticle(article);
    }
  };

  const loginAdmin = () => {
    if (pin === "2468") {
      setAdmin(true);
      setPin("");
    } else {
      Alert.alert("မှားနေပါတယ်", "Admin PIN ပြန်စစ်ပါ။");
    }
  };

  const publishNews = async () => {
    if (!title.trim() || !summary.trim()) {
      Alert.alert("လိုအပ်နေပါတယ်", "သတင်းခေါင်းစဉ်နဲ့ အကြောင်းအရာ ဖြည့်ပါ။");
      return;
    }

    const item = {
      id: editing || String(Date.now()),
      title: title.trim(),
      translatedTitle: title.trim(),
      summary: summary.trim(),
      translatedSummary: summary.trim(),
      category,
      source: source.trim() || "Admin",
      sourceName: sourceName.trim() || "United Pluse",
      url: source.trim().startsWith("http") ? source.trim() : "",
      date: new Date().toLocaleString(),
      verified: false
    };

    let updated;

    if (editing) {
      updated = localNews.map(x =>
        x.id === editing ? item : x
      );
    } else {
      updated = [item, ...localNews];
    }

    await saveLocalNews(updated);

    setTitle("");
    setSummary("");
    setSource("");
    setSourceName("");
    setEditing(null);

    Alert.alert("အောင်မြင်ပါပြီ", "သတင်းသိမ်းပြီးပါပြီ။");
  };

  const deleteNews = (id) => {
    Alert.alert(
      "ဖျက်မလား",
      "ဒီသတင်းကို ဖျက်မှာ သေချာပါသလား။",
      [
        {text: "မဖျက်ပါ", style: "cancel"},
        {
          text: "ဖျက်မယ်",
          style: "destructive",
          onPress: () => {
            saveLocalNews(localNews.filter(x => x.id !== id));
          }
        }
      ]
    );
  };

  const formatDate = (value) => {
    if (!value) return "ရက်စွဲ မသိရသေးပါ";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return String(value);

    return date.toLocaleString();
  };

  const NewsCard = ({item}) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => openArticle(item)}
      activeOpacity={0.8}
    >
      <Text style={styles.category}>{item.category || "Team News"}</Text>

      <Text style={styles.newsTitle}>
        {my
          ? item.translatedTitle || item.title
          : item.title}
      </Text>

      <Text style={styles.englishTitle}>
        {item.title || ""}
      </Text>

      <Text style={styles.description}>
        {my
          ? item.translatedSummary || item.summary
          : item.summary}
      </Text>

      <Text style={styles.small}>
        {item.sourceName || item.source || "News"} • {item.date || ""}
      </Text>

      <Text style={styles.readMore}>သတင်းဖတ်ရန် ›</Text>
    </TouchableOpacity>
  );

  const MatchCard = ({item}) => (
    <View style={styles.card}>
      <Text style={styles.category}>
        {item.competition || "Football"}
      </Text>

      <Text style={styles.small}>
        {formatDate(item.date)}
      </Text>

      <View style={styles.matchRow}>
        <Text style={styles.teamName}>
          {item.homeName}
        </Text>

        <Text style={styles.score}>
          {item.homeScore} - {item.awayScore}
        </Text>

        <Text style={styles.teamName}>
          {item.awayName}
        </Text>
      </View>

      <Text style={styles.status}>
        {item.status || "Scheduled"}
      </Text>

      {item.url ? (
        <TouchableOpacity
          onPress={() => Linking.openURL(item.url).catch(() => {})}
        >
          <Text style={styles.readMore}>ပွဲအသေးစိတ် ›</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  const allNews = [...localNews, ...news];

  const page = () => {
    if (selectedArticle) {
      return (
        <View style={{flex: 1, backgroundColor: BG}}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => setSelectedArticle(null)}
          >
            <Text style={styles.backText}>‹ နောက်သို့</Text>
          </TouchableOpacity>

          <WebView
            source={{uri: selectedArticle.url}}
            style={{flex: 1, backgroundColor: BG}}
            javaScriptEnabled
            domStorageEnabled
            startInLoadingState
            renderLoading={() => (
              <ActivityIndicator color={RED} size="large" />
            )}
          />
        </View>
      );
    }

    if (tab === "Home") {
      return (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>MANCHESTER UNITED</Text>
            <Text style={styles.heroSubtitle}>UNITED PLUSE</Text>
            <Text style={styles.heroText}>
              သရဲနီတို့ရဲ့ အိမ်
            </Text>
          </View>

          <Text style={styles.heading}>မန်ယူသတင်းများ</Text>

          <TouchableOpacity
            style={styles.mainButton}
            onPress={() => setTab("News")}
          >
            <Text style={styles.buttonText}>သတင်းများ ဖတ်ရန်</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.mainButton}
            onPress={() => {
              setTab("Matches");
              fetchMatches();
            }}
          >
            <Text style={styles.buttonText}>ပွဲစဉ်များ ကြည့်ရန်</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.mainButton}
            onPress={() => setTab("Players")}
          >
            <Text style={styles.buttonText}>ကစားသမားများ</Text>
          </TouchableOpacity>

          <Text style={styles.heading}>နောက်ဆုံးသတင်း</Text>

          {allNews.slice(0, 4).map(item => (
            <NewsCard key={item.id} item={item} />
          ))}
        </ScrollView>
      );
    }

    if (tab === "News") {
      return (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={fetchNews}
              tintColor={RED}
            />
          }
        >
          <Text style={styles.heading}>မန်ယူသတင်းများ</Text>

          <TouchableOpacity
            style={styles.languageButton}
            onPress={() => setLang(my ? "en" : "my")}
          >
            <Text style={styles.buttonText}>
              {my ? "English ဖတ်ရန်" : "မြန်မာဘာသာ ဖတ်ရန်"}
            </Text>
          </TouchableOpacity>

          {loading && news.length === 0 ? (
            <ActivityIndicator color={RED} size="large" />
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Text style={styles.small}>
            နောက်ဆုံးပြင်ဆင်ချိန် - {lastUpdated}
          </Text>

          {localNews.map(item => (
            <NewsCard key={item.id} item={item} />
          ))}

          {news.map(item => (
            <NewsCard key={item.id} item={item} />
          ))}

          {!loading && allNews.length === 0 ? (
            <Text style={styles.description}>
              သတင်းမရှိသေးပါ။
            </Text>
          ) : null}
        </ScrollView>
      );
    }

    if (tab === "Matches") {
      return (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={matchLoading}
              onRefresh={fetchMatches}
              tintColor={RED}
            />
          }
        >
          <Text style={styles.heading}>မန်ယူပွဲစဉ်များ</Text>

          <TouchableOpacity
            style={styles.mainButton}
            onPress={fetchMatches}
            disabled={matchLoading}
          >
            <Text style={styles.buttonText}>
              {matchLoading ? "စစ်ဆေးနေသည်..." : "ပွဲစဉ် Refresh"}
            </Text>
          </TouchableOpacity>

          {matchLoading ? (
            <ActivityIndicator color={RED} size="large" />
          ) : null}

          {matchError ? (
            <Text style={styles.error}>{matchError}</Text>
          ) : null}

          <Text style={styles.small}>
            နောက်ဆုံးစစ်ဆေးချိန် - {matchUpdated}
          </Text>

          {matches.map(item => (
            <MatchCard key={item.id} item={item} />
          ))}

          {!matchLoading && matches.length === 0 ? (
            <Text style={styles.description}>
              ပွဲစဉ်အချက်အလက် မရသေးပါ။ Refresh ပြန်နှိပ်ပါ။
            </Text>
          ) : null}

          <TouchableOpacity
            style={styles.mainButton}
            onPress={() =>
              Linking.openURL(
                "https://www.youtube.com/@ManchesterUnited"
              ).catch(() => {})
            }
          >
            <Text style={styles.buttonText}>
              မန်ယူ Official YouTube
            </Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    if (tab === "Players") {
      return (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.heading}>ကစားသမားများ</Text>
          <Text style={styles.description}>
            ကစားသမားစာရင်းကို နောက်ထပ်အဆင့်တွင် ထည့်သွင်းပေးမည်။
          </Text>
        </ScrollView>
      );
    }

    if (tab === "Club") {
      return (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.heading}>Manchester United</Text>
          <Text style={styles.description}>
            မန်ချက်စတာယူနိုက်တက် ဘောလုံးအသင်း၏ သတင်းနှင့်
            ပွဲစဉ်များကို United Pluse မှာ စုစည်းကြည့်ရှုနိုင်ပါသည်။
          </Text>

          <TouchableOpacity
            style={styles.mainButton}
            onPress={() =>
              Linking.openURL("https://www.manutd.com").catch(() => {})
            }
          >
            <Text style={styles.buttonText}>Official Website</Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    if (tab === "Admin") {
      return (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.heading}>Admin Panel</Text>

          {!admin ? (
            <>
              <Text style={styles.description}>Admin PIN ထည့်ပါ</Text>

              <TextInput
                style={styles.input}
                value={pin}
                onChangeText={setPin}
                placeholder="PIN"
                placeholderTextColor={MUTED}
                keyboardType="number-pad"
                secureTextEntry
              />

              <TouchableOpacity
                style={styles.mainButton}
                onPress={loginAdmin}
              >
                <Text style={styles.buttonText}>Login</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.description}>သတင်းအသစ်တင်ရန်</Text>

              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="သတင်းခေါင်းစဉ်"
                placeholderTextColor={MUTED}
              />

              <TextInput
                style={[styles.input, styles.textArea]}
                value={summary}
                onChangeText={setSummary}
                placeholder="သတင်းအကြောင်းအရာ"
                placeholderTextColor={MUTED}
                multiline
              />

              <TextInput
                style={styles.input}
                value={source}
                onChangeText={setSource}
                placeholder="သတင်း Link (ရှိလျှင်)"
                placeholderTextColor={MUTED}
                autoCapitalize="none"
              />

              <TextInput
                style={styles.input}
                value={sourceName}
                onChangeText={setSourceName}
                placeholder="သတင်းဌာနအမည်"
                placeholderTextColor={MUTED}
              />

              <ScrollView horizontal>
                {categories.map(item => (
                  <TouchableOpacity
                    key={item}
                    style={[
                      styles.categoryButton,
                      category === item && {backgroundColor: RED}
                    ]}
                    onPress={() => setCategory(item)}
                  >
                    <Text style={styles.buttonText}>{item}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <TouchableOpacity
                style={styles.mainButton}
                onPress={publishNews}
              >
                <Text style={styles.buttonText}>
                  {editing ? "ပြင်ဆင်သိမ်းရန်" : "သတင်းတင်ရန်"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.mainButton}
                onPress={() => {
                  setAdmin(false);
                  setEditing(null);
                }}
              >
                <Text style={styles.buttonText}>Logout</Text>
              </TouchableOpacity>

              <Text style={styles.heading}>တင်ထားသောသတင်းများ</Text>

              {localNews.map(item => (
                <View key={item.id} style={styles.card}>
                  <Text style={styles.newsTitle}>{item.title}</Text>

                  <TouchableOpacity
                    onPress={() => {
                      setEditing(item.id);
                      setTitle(item.title || "");
                      setSummary(item.summary || "");
                      setSource(item.url || "");
                      setSourceName(item.sourceName || "");
                      setCategory(item.category || categories[0]);
                    }}
                  >
                    <Text style={styles.readMore}>ပြင်ဆင်ရန်</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => deleteNews(item.id)}
                  >
                    <Text style={styles.deleteText}>ဖျက်ရန်</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </>
          )}
        </ScrollView>
      );
    }

    return null;
  };

  const nav = ["Home", "News", "Matches", "Players", "Club", "Admin"];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={BG} barStyle="light-content" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>UNITED PLUSE</Text>
        <Text style={styles.headerSub}>MANCHESTER UNITED FANS</Text>
      </View>

      <View style={{flex: 1}}>
        {page()}
      </View>

      {!selectedArticle ? (
        <View style={styles.bottomNav}>
          {nav.map(name => (
            <TouchableOpacity
              key={name}
              style={[
                styles.navItem,
                tab === name && styles.activeNav
              ]}
              onPress={() => {
                setTab(name);
                if (name === "Matches") fetchMatches();
                if (name === "News") fetchNews();
              }}
            >
              <Text
                style={[
                  styles.navText,
                  tab === name && styles.activeNavText
                ]}
              >
                {name === "Home" ? "ပင်မ" :
                 name === "News" ? "သတင်း" :
                 name === "Matches" ? "ပွဲစဉ်" :
                 name === "Players" ? "ကစားသမား" :
                 name === "Club" ? "အသင်း" : "Admin"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG
  },
  header: {
    padding: 15,
    backgroundColor: "#181818",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#333"
  },
  headerTitle: {
    color: RED,
    fontSize: 23,
    fontWeight: "bold"
  },
  headerSub: {
    color: MUTED,
    fontSize: 10,
    marginTop: 3
  },
  content: {
    padding: 14,
    paddingBottom: 30
  },
  hero: {
    backgroundColor: "#241010",
    padding: 25,
    borderRadius: 14,
    alignItems: "center",
    marginBottom: 20
  },
  heroTitle: {
    color: "white",
    fontSize: 22,
    fontWeight: "bold",
    textAlign: "center"
  },
  heroSubtitle: {
    color: RED,
    fontSize: 19,
    fontWeight: "bold",
    marginTop: 8
  },
  heroText: {
    color: "white",
    marginTop: 8
  },
  heading: {
    color: "white",
    fontSize: 20,
    fontWeight: "bold",
    marginVertical: 14
  },
  card: {
    backgroundColor: CARD,
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#292929"
  },
  category: {
    color: RED,
    fontWeight: "bold",
    fontSize: 12,
    marginBottom: 7
  },
  newsTitle: {
    color: "white",
    fontSize: 17,
    fontWeight: "bold",
    marginBottom: 8
  },
  englishTitle: {
    color: "#D0D0D0",
    fontSize: 13,
    marginBottom: 8
  },
  description: {
    color: "#E0E0E0",
    fontSize: 14,
    lineHeight: 23,
    marginVertical: 7
  },
  small: {
    color: MUTED,
    fontSize: 11,
    marginTop: 7
  },
  readMore: {
    color: RED,
    fontWeight: "bold",
    marginTop: 12
  },
  mainButton: {
    backgroundColor: RED,
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
    marginVertical: 7
  },
  languageButton: {
    backgroundColor: "#333",
    padding: 12,
    borderRadius: 9,
    alignItems: "center",
    marginBottom: 12
  },
  buttonText: {
    color: "white",
    fontWeight: "bold"
  },
  matchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginVertical: 15
  },
  teamName: {
    color: "white",
    fontSize: 12,
    flex: 1,
    textAlign: "center"
  },
  score: {
    color: "white",
    fontSize: 20,
    fontWeight: "bold",
    marginHorizontal: 8
  },
  status: {
    color: RED,
    textAlign: "center",
    fontWeight: "bold"
  },
  error: {
    color: "#FF7777",
    marginVertical: 12
  },
  input: {
    backgroundColor: CARD,
    color: "white",
    borderRadius: 9,
    padding: 13,
    marginVertical: 7,
    borderWidth: 1,
    borderColor: "#444"
  },
  textArea: {
    minHeight: 110,
    textAlignVertical: "top"
  },
  categoryButton: {
    backgroundColor: "#333",
    padding: 10,
    borderRadius: 8,
    marginRight: 7,
    marginVertical: 8
  },
  deleteText: {
    color: "#FF5555",
    marginTop: 12,
    fontWeight: "bold"
  },
  backButton: {
    padding: 14,
    backgroundColor: CARD
  },
  backText: {
    color: "white",
    fontSize: 16
  },
  bottomNav: {
    flexDirection: "row",
    backgroundColor: "#181818",
    borderTopWidth: 1,
    borderTopColor: "#333",
    paddingVertical: 8
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8
  },
  navText: {
    color: MUTED,
    fontSize: 10
  },
  activeNav: {
    borderTopWidth: 2,
    borderTopColor: RED
  },
  activeNavText: {
    color: RED,
    fontWeight: "bold"
  }
});
