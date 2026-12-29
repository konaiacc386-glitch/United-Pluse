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
  "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/teams/360/schedule?season=2026";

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
  const [selectedMatch, setSelectedMatch] = useState(null);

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
  const [matchFilter, setMatchFilter] = useState("upcoming");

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

  // ပွဲစဉ်အချက်အလက် ရယူခြင်း
  const fetchMatches = useCallback(async () => {
    setMatchLoading(true);
    setMatchError("");

    try {
      const response = await fetch(MATCH_URL);

      if (!response.ok) {
        throw new Error("Match data unavailable");
      }

      const data = await response.json();

      const rawEvents = Array.isArray(data?.events)
        ? data.events
        : Array.isArray(data?.schedule)
          ? data.schedule
          : [];

      const now = Date.now();

      const unitedGames = rawEvents
        .map(event => {
          const competition =
            event?.competitions?.[0] ||
            event?.competitions?.items?.[0] ||
            {};

          const teams = Array.isArray(competition?.competitors)
            ? competition.competitors
            : Array.isArray(event?.competitors)
              ? event.competitors
              : [];

          const isUnited = teams.some(team => {
            const name =
              team?.team?.displayName ||
              team?.team?.name ||
              team?.displayName ||
              team?.name ||
              "";

            return name.toLowerCase().includes("manchester united");
          });

          if (!isUnited) return null;

          const home =
            teams.find(team => team?.homeAway === "home") ||
            teams[0] ||
            {};

          const away =
            teams.find(team => team?.homeAway === "away") ||
            teams[1] ||
            {};

          const status = event?.status?.type ||
            competition?.status?.type ||
            {};

          const eventDate = event?.date || competition?.date || "";

          const eventTime = eventDate
            ? new Date(eventDate).getTime()
            : 0;

          const state =
            status?.state ||
            (eventTime && eventTime < now ? "post" : "pre");

          const detailLink = Array.isArray(event?.links)
            ? event.links.find(link =>
                String(link?.href || "").includes("espn.com")
              )?.href
            : "";

          return {
            id: String(event?.id || competition?.id || eventDate),
            date: eventDate,
            state,
            status:
              status?.shortDetail ||
              status?.description ||
              (state === "post" ? "Full Time" : "Scheduled"),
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
            url: detailLink
          };
        })
        .filter(Boolean);

      unitedGames.sort((a, b) => {
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      });

      setMatches(unitedGames);
      setMatchUpdated(new Date().toLocaleString());

      if (!unitedGames.length) {
        setMatchError(
          "ပွဲစဉ် မတွေ့သေးပါ။ နောက်မှ Refresh ပြန်လုပ်ကြည့်ပါ။"
        );
      }
    } catch (error) {
      setMatchError(
        "ပွဲစဉ်အချက်အလက် မရသေးပါ။ Internet စစ်ပြီး ပြန်ကြိုးစားပါ။"
      );
    } finally {
      setMatchLoading(false);
    }
  }, []);
    useEffect(() => {
    loadLocalNews();
    fetchNews();
    fetchMatches();
  }, [fetchNews, fetchMatches]);

  const upcomingMatches = matches.filter(
    item => item.state !== "post"
  );

  const pastMatches = matches.filter(
    item => item.state === "post"
  );

  const openMatch = item => {
    setSelectedMatch(item);
  };

  const matchUrl = selectedMatch
    ? selectedMatch.url ||
      `https://www.espn.com/soccer/match/_/gameId/${selectedMatch.id}`
    : "";

  const formatMatchDate = date => {
    if (!date) return "ရက်စွဲ မသိရသေးပါ";
    return new Date(date).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  const MatchCard = ({item}) => (
    <TouchableOpacity
      style={styles.matchCard}
      onPress={() => openMatch(item)}
      activeOpacity={0.8}
    >
      <Text style={styles.matchDate}>
        {formatMatchDate(item.date)}
      </Text>

      <View style={styles.matchTeams}>
        <View style={styles.teamSide}>
          <Text style={styles.teamName}>
            {item.homeName}
          </Text>
        </View>

        <View style={styles.scoreBox}>
          <Text style={styles.scoreText}>
            {item.homeScore} - {item.awayScore}
          </Text>
          <Text style={styles.matchStatus}>
            {item.status}
          </Text>
        </View>

        <View style={styles.teamSide}>
          <Text style={styles.teamName}>
            {item.awayName}
          </Text>
        </View>
      </View>

      <Text style={styles.matchTap}>
        ပွဲအသေးစိတ် ကြည့်ရန် ›
      </Text>
    </TouchableOpacity>
  );

  const NewsCard = ({item}) => (
    <TouchableOpacity
      style={styles.newsCard}
      onPress={() => setSelectedNews(item)}
      activeOpacity={0.8}
    >
      <Text style={styles.newsTitle}>
        {item.title}
      </Text>

      <Text style={styles.newsSummary}>
        {item.summary || item.description || ""}
      </Text>

      <Text style={styles.newsSource}>
        {item.source || "Manchester United News"}
      </Text>
    </TouchableOpacity>
  );

  if (selectedMatch) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.detailHeader}>
          <TouchableOpacity
            onPress={() => setSelectedMatch(null)}
            style={styles.backButton}
          >
            <Text style={styles.backText}>‹ နောက်သို့</Text>
          </TouchableOpacity>

          <Text style={styles.detailTitle}>
            ပွဲအသေးစိတ်
          </Text>
        </View>

        <WebView
          source={{uri: matchUrl}}
          style={styles.webView}
          startInLoadingState={true}
          javaScriptEnabled={true}
          domStorageEnabled={true}
        />
      </SafeAreaView>
    );
  }

  if (selectedNews) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.detailHeader}>
          <TouchableOpacity
            onPress={() => setSelectedNews(null)}
            style={styles.backButton}
          >
            <Text style={styles.backText}>‹ နောက်သို့</Text>
          </TouchableOpacity>

          <Text style={styles.detailTitle}>
            သတင်းဖတ်ရန်
          </Text>
        </View>

        <WebView
          source={{
            uri: selectedNews.url ||
              selectedNews.link ||
              "https://www.manutd.com/"
          }}
          style={styles.webView}
          startInLoadingState={true}
          javaScriptEnabled={true}
          domStorageEnabled={true}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor={BG}
        barStyle="light-content"
      />

      <View style={styles.header}>
        <Text style={styles.logoText}>UNITED PLUSE</Text>
        <Text style={styles.headerSub}>
          Manchester United Fan App
        </Text>
      </View>

      <ScrollView style={styles.content}>
        {activeTab === "Home" && (
          <View>
            <Text style={styles.sectionTitle}>
              Manchester United
            </Text>

            <Text style={styles.welcomeText}>
              မန်ယူပရိသတ်များအားလုံး ကြိုဆိုပါတယ် ❤️
            </Text>

            <TouchableOpacity
              style={styles.homeCard}
              onPress={() => setActiveTab("News")}
            >
              <Text style={styles.homeCardTitle}>
                နောက်ဆုံး မန်ယူသတင်းများ
              </Text>
              <Text style={styles.homeCardSub}>
                သတင်းအသစ်များ ဖတ်ရှုရန် ›
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.homeCard}
              onPress={() => setActiveTab("Matches")}
            >
              <Text style={styles.homeCardTitle}>
                ပွဲစဉ်နှင့် ရလဒ်များ
              </Text>
              <Text style={styles.homeCardSub}>
                ပွဲစဉ်များ ကြည့်ရန် ›
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.homeCard}
              onPress={() => setActiveTab("Players")}
            >
              <Text style={styles.homeCardTitle}>
                ကစားသမားများ
              </Text>
              <Text style={styles.homeCardSub}>
                ကစားသမားစာရင်း ›
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {activeTab === "News" && (
          <View>
            <Text style={styles.sectionTitle}>
              မန်ယူသတင်းများ
            </Text>

            <TouchableOpacity
              style={styles.refreshButton}
              onPress={fetchNews}
            >
              <Text style={styles.refreshText}>
                သတင်း Refresh ပြုလုပ်ရန်
              </Text>
            </TouchableOpacity>

            {newsLoading && (
              <ActivityIndicator
                color={RED}
                size="large"
              />
            )}

            {newsError !== "" && (
              <Text style={styles.errorText}>
                {newsError}
              </Text>
            )}

            {news.map((item, index) => (
              <NewsCard
                key={item.id || index}
                item={item}
              />
            ))}

            {localNews.map((item, index) => (
              <NewsCard
                key={`local-${item.id || index}`}
                item={item}
              />
            ))}
          </View>
        )}

        {activeTab === "Matches" && (
          <View>
            <Text style={styles.sectionTitle}>
              ပွဲစဉ်နှင့် ရလဒ်များ
            </Text>

            <TouchableOpacity
              style={styles.refreshButton}
              onPress={fetchMatches}
            >
              <Text style={styles.refreshText}>
                ပွဲစဉ် Refresh ပြုလုပ်ရန်
              </Text>
            </TouchableOpacity>

            <Text style={styles.updatedText}>
              နောက်ဆုံး ပြင်ဆင်ချိန် - {matchUpdated}
            </Text>

            <View style={styles.filterRow}>
              <TouchableOpacity
                style={[
                  styles.filterButton,
                  matchFilter === "upcoming" &&
                    styles.filterActive
                ]}
                onPress={() => setMatchFilter("upcoming")}
              >
                <Text style={styles.filterText}>
                  ရှေ့လာမည့်ပွဲ
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.filterButton,
                  matchFilter === "past" &&
                    styles.filterActive
                ]}
                onPress={() => setMatchFilter("past")}
              >
                <Text style={styles.filterText}>
                  ပြီးခဲ့သည့်ပွဲ
                </Text>
              </TouchableOpacity>
            </View>

            {matchLoading && (
              <ActivityIndicator
                color={RED}
                size="large"
              />
            )}

            {matchError !== "" && (
              <Text style={styles.errorText}>
                {matchError}
              </Text>
            )}

            {matchFilter === "upcoming" &&
              upcomingMatches.map(item => (
                <MatchCard
                  key={item.id}
                  item={item}
                />
              ))}

            {matchFilter === "past" &&
              pastMatches.map(item => (
                <MatchCard
                  key={item.id}
                  item={item}
                />
              ))}

            {!matchLoading &&
              matchFilter === "upcoming" &&
              upcomingMatches.length === 0 && (
                <Text style={styles.emptyText}>
                  ရှေ့လာမည့်ပွဲ မတွေ့သေးပါ။
                </Text>
              )}

            {!matchLoading &&
              matchFilter === "past" &&
              pastMatches.length === 0 && (
                <Text style={styles.emptyText}>
                  ပြီးခဲ့သည့်ပွဲ မတွေ့သေးပါ။
                </Text>
              )}
          </View>
        )}

        {activeTab === "Players" && (
          <View>
            <Text style={styles.sectionTitle}>
              ကစားသမားများ
            </Text>
            <Text style={styles.emptyText}>
              ကစားသမားစာရင်းကို မကြာမီ ထည့်သွင်းပေးပါမယ်။
            </Text>
          </View>
        )}

        {activeTab === "Club" && (
          <View>
            <Text style={styles.sectionTitle}>
              Manchester United
            </Text>
            <Text style={styles.welcomeText}>
              Official Website
            </Text>
            <TouchableOpacity
              style={styles.homeCard}
              onPress={() =>
                setSelectedNews({
                  url: "https://www.manutd.com/"
                })
              }
            >
              <Text style={styles.homeCardTitle}>
                မန်ယူတရားဝင်ဝက်ဘ်ဆိုက်
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {activeTab === "Admin" && (
          <View>
            <Text style={styles.sectionTitle}>
              Admin Panel
            </Text>

            <TextInput
              style={styles.input}
              placeholder="Admin PIN"
              placeholderTextColor="#888"
              secureTextEntry
              value={adminPin}
              onChangeText={setAdminPin}
            />

            <TouchableOpacity
              style={styles.refreshButton}
              onPress={checkAdmin}
            >
              <Text style={styles.refreshText}>
                ဝင်ရောက်ရန်
              </Text>
            </TouchableOpacity>

            {adminAllowed && (
              <View>
                <TextInput
                  style={styles.input}
                  placeholder="သတင်းခေါင်းစဉ်"
                  placeholderTextColor="#888"
                  value={newTitle}
                  onChangeText={setNewTitle}
                />

                <TextInput
                  style={[styles.input, styles.multiline]}
                  placeholder="သတင်းအကြောင်းအရာ"
                  placeholderTextColor="#888"
                  multiline
                  value={newSummary}
                  onChangeText={setNewSummary}
                />

                <TextInput
                  style={styles.input}
                  placeholder="သတင်း Link"
                  placeholderTextColor="#888"
                  value={newUrl}
                  onChangeText={setNewUrl}
                />

                <TouchableOpacity
                  style={styles.refreshButton}
                  onPress={addLocalNews}
                >
                  <Text style={styles.refreshText}>
                    သတင်းတင်ရန်
                  </Text>
                </TouchableOpacity>

                {localNews.map((item, index) => (
                  <View
                    key={item.id || index}
                    style={styles.newsCard}
                  >
                    <Text style={styles.newsTitle}>
                      {item.title}
                    </Text>

                    <TouchableOpacity
                      onPress={() => deleteLocalNews(item.id)}
                    >
                      <Text style={styles.deleteText}>
                        ဖျက်ရန်
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <View style={styles.bottomNav}>
        {["Home", "News", "Matches", "Players", "Club", "Admin"].map(tab => (
          <TouchableOpacity
            key={tab}
            style={[
              styles.navItem,
              activeTab === tab && styles.navActive
            ]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={styles.navText}>
              {tab === "Home" ? "ပင်မ" :
               tab === "News" ? "သတင်း" :
               tab === "Matches" ? "ပွဲစဉ်" :
               tab === "Players" ? "ကစားသမား" :
               tab === "Club" ? "အသင်း" : "Admin"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG
  },
  header: {
    padding: 18,
    backgroundColor: CARD,
    alignItems: "center"
  },
  logoText: {
    color: RED,
    fontSize: 25,
    fontWeight: "bold"
  },
  headerSub: {
    color: "#aaa",
    fontSize: 12
  },
  content: {
    flex: 1,
    padding: 14
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 14
  },
  welcomeText: {
    color: "#ddd",
    fontSize: 16,
    marginBottom: 16
  },
  homeCard: {
    backgroundColor: CARD,
    padding: 18,
    borderRadius: 12,
    marginBottom: 12
  },
  homeCardTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "bold"
  },
  homeCardSub: {
    color: "#aaa",
    marginTop: 8
  },
  newsCard: {
    backgroundColor: CARD,
    padding: 15,
    borderRadius: 12,
    marginBottom: 12
  },
  newsTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "bold",
    marginBottom: 8
  },
  newsSummary: {
    color: "#ccc",
    fontSize: 14,
    lineHeight: 21
  },
  newsSource: {
    color: RED,
    fontSize: 12,
    marginTop: 10
  },
  refreshButton: {
    backgroundColor: RED,
    padding: 13,
    borderRadius: 9,
    alignItems: "center",
    marginBottom: 14
  },
  refreshText: {
    color: "#fff",
    fontWeight: "bold"
  },
  errorText: {
    color: "#ff7777",
    marginVertical: 10
  },
  emptyText: {
    color: "#aaa",
    textAlign: "center",
    marginTop: 25,
    fontSize: 15
  },
  matchCard: {
    backgroundColor: CARD,
    padding: 15,
    borderRadius: 12,
    marginBottom: 12
  },
  matchDate: {
    color: "#aaa",
    fontSize: 12,
    marginBottom: 12
  },
  matchTeams: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  teamSide: {
    flex: 1
  },
  teamName: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "bold",
    textAlign: "center"
  },
  scoreBox: {
    alignItems: "center",
    paddingHorizontal: 8
  },
  scoreText: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "bold"
  },
  matchStatus: {
    color: RED,
    fontSize: 11,
    marginTop: 4
  },
  matchTap: {
    color: "#aaa",
    fontSize: 12,
    textAlign: "right",
    marginTop: 12
  },
  filterRow: {
    flexDirection: "row",
    marginBottom: 15,
    gap: 10
  },
  filterButton: {
    flex: 1,
    padding: 12,
    borderRadius: 9,
    backgroundColor: CARD,
    alignItems: "center"
  },
  filterActive: {
    backgroundColor: RED
  },
  filterText: {
    color: "#fff",
    fontWeight: "bold"
  },
  updatedText: {
    color: "#888",
    fontSize: 11,
    marginBottom: 12
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    backgroundColor: CARD
  },
  backButton: {
    paddingRight: 12
  },
  backText: {
    color: RED,
    fontSize: 16,
    fontWeight: "bold"
  },
  detailTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "bold"
  },
  webView: {
    flex: 1,
    backgroundColor: BG
  },
  input: {
    backgroundColor: CARD,
    color: "#fff",
    padding: 13,
    borderRadius: 9,
    marginBottom: 12
  },
  multiline: {
    minHeight: 100,
    textAlignVertical: "top"
  },
  deleteText: {
    color: "#ff7777",
    marginTop: 12
  },
  bottomNav: {
    flexDirection: "row",
    backgroundColor: CARD,
    paddingVertical: 9,
    justifyContent: "space-around"
  },
  navItem: {
    padding: 5
  },
  navActive: {
    borderBottomWidth: 2,
    borderBottomColor: RED
  },
  navText: {
    color: "#fff",
    fontSize: 11
  }
});
