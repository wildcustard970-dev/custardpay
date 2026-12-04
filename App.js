import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';

const STORAGE_KEY = 'publisher-pay-demo-v1';
const PAYOUT_MINIMUM = 25;
const DEMO_ECPM = 2.5;
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';
const WEBSITE_URL = API_URL.replace(/\/$/, '');
const INITIAL_PLACEMENTS = [
  { id: 'pub_demo_home_banner', name: 'Home screen banner', format: 'Banner' },
  { id: 'pub_demo_article_feed', name: 'Article feed', format: 'Native' },
];

const money = (amount) => `$${amount.toFixed(2)}`;

function TabButton({ label, active, onPress }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={styles.tabButton}
    >
      <Text style={[styles.tabLabel, active && styles.activeTabLabel]}>{label}</Text>
    </Pressable>
  );
}

function StatCard({ label, value, note }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statNote}>{note}</Text>
    </View>
  );
}

export default function App() {
  const [tab, setTab] = useState('Overview');
  const [token, setToken] = useState('');
  const [account, setAccount] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [licenseAccepted, setLicenseAccepted] = useState(false);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [apiError, setApiError] = useState('');
  const [placements, setPlacements] = useState(INITIAL_PLACEMENTS);
  const [impressions, setImpressions] = useState(0);
  const [payouts, setPayouts] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadSavedData() {
      try {
        const savedToken = await AsyncStorage.getItem('publisher-pay-auth-token');
        if (savedToken && active) setToken(savedToken);
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved && active) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed.placements) && Array.isArray(parsed.payouts)) {
            setPlacements(parsed.placements);
            setPayouts(parsed.payouts);
            setImpressions(Number.isFinite(parsed.impressions) ? parsed.impressions : 0);
          }
        }
      } catch {
        if (active) setStorageError('Saved demo data could not be loaded.');
      } finally {
        if (active) setLoaded(true);
      }
    }

    loadSavedData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ placements, impressions, payouts }),
    ).catch(() => setStorageError('Changes could not be saved on this device.'));
  }, [loaded, placements, impressions, payouts]);

  useEffect(() => {
    if (!token) {
      setAccount(null);
      return;
    }
    apiRequest('/api/me')
      .then((data) => setAccount(data.user))
      .catch((error) => setApiError(error.message));
  }, [token]);

  async function apiRequest(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The backend request failed.');
    return data;
  }

  async function registerAccount() {
    setApiError('');
    if (!licenseAccepted || !privacyAcknowledged) {
      setApiError('Accept the Licence Agreement and acknowledge the Privacy Notice before creating an account.');
      return;
    }
    try {
      const data = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          licenseAccepted: true,
          privacyAcknowledged: true,
        }),
      });
      await AsyncStorage.setItem('publisher-pay-auth-token', data.token);
      setToken(data.token);
      setAccount(data.user);
      setPassword('');
      setLicenseAccepted(false);
      setPrivacyAcknowledged(false);
    } catch (error) {
      setApiError(error.message);
    }
  }

  async function openLegalPage(path) {
    try {
      await Linking.openURL(`${WEBSITE_URL}${path}`);
    } catch (error) {
      setApiError(`Could not open the legal page: ${error.message}`);
    }
  }

  async function loginAccount() {
    setApiError('');
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await AsyncStorage.setItem('publisher-pay-auth-token', data.token);
      setToken(data.token);
      setAccount(data.user);
      setPassword('');
    } catch (error) {
      setApiError(error.message);
    }
  }

  async function logoutAccount() {
    await AsyncStorage.removeItem('publisher-pay-auth-token');
    setToken('');
    setAccount(null);
  }

  const grossEarnings = (impressions / 1000) * DEMO_ECPM;
  const paidOut = payouts.reduce((sum, payout) => sum + payout.amount, 0);
  const available = Math.max(0, grossEarnings - paidOut);

  function simulateImpressions() {
    if (!token) {
      Alert.alert('Account required', 'Create or sign in to an account before recording verified impressions.');
      return;
    }
    const placement = placements[0];
    if (!placement) return;
    apiRequest('/api/impressions/batch', {
      method: 'POST',
      body: JSON.stringify({
        placementId: placement.id,
        count: 1000,
        deviceId: 'demo-device',
      }),
    }).then(() => {
      setImpressions((current) => current + 1000);
      setApiError('');
    }).catch((error) => setApiError(error.message));
  }

  function createPlacement() {
    if (!token) {
      Alert.alert('Account required', 'Create or sign in to an account before creating an ad placement.');
      return;
    }
    const number = placements.length + 1;
    const placement = {
      id: `pub_demo_custom_${Date.now().toString(36)}`,
      name: `Custom placement ${number}`,
      format: 'Banner',
    };
    apiRequest('/api/placements', {
      method: 'POST',
      body: JSON.stringify({ name: placement.name, format: placement.format }),
    }).then((data) => {
      setPlacements((current) => [...current, data.placement]);
      setApiError('');
      Alert.alert('Placement created', `${placement.name} is saved and awaiting verification.`);
    }).catch((error) => setApiError(error.message));
  }

  function requestPayout() {
    if (!token) {
      Alert.alert('Account required', 'Create or sign in to an account before requesting a payout.');
      return;
    }
    if (available < PAYOUT_MINIMUM) {
      Alert.alert(
        'Minimum not reached',
        `The demo payout minimum is ${money(PAYOUT_MINIMUM)}.`,
      );
      return;
    }

    apiRequest('/api/payouts', { method: 'POST' })
      .then((data) => {
        setPayouts((current) => [{
          id: data.payout.id,
          amount: data.payout.amountCents / 100,
          date: new Date(data.payout.createdAt).toLocaleDateString(),
          status: 'Manual review',
        }, ...current]);
        setApiError('');
        Alert.alert('Payout submitted', 'The request is pending manual review.');
      })
      .catch((error) => setApiError(error.message));
  }

  if (!loaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#3157D5" />
        <Text style={styles.loadingText}>Loading your demo account...</Text>
      </View>
    );
  }

  return (
    <View style={styles.app}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>PUBLISHER STUDIO</Text>
            <Text style={styles.title}>
              {tab === 'Overview' ? 'Your earnings' : tab}
            </Text>
          </View>
          <View style={styles.avatar} accessible accessibilityRole="image" accessibilityLabel="Custard tree symbol">
            <Text style={styles.avatarText}>🌳</Text>
          </View>
        </View>

        <View style={styles.demoNotice}>
          <Text style={styles.noticeTitle}>Demo mode</Text>
          <Text style={styles.noticeText}>
            Ads, earnings, and payout requests are simulated. This app does not
            serve real ads or transfer money.
          </Text>
        </View>

        {storageError ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            {storageError}
          </Text>
        ) : null}
        {apiError ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            {apiError}
          </Text>
        ) : null}

        {tab === 'Overview' && (
          <>
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Available demo earnings</Text>
              <Text style={styles.balanceAmount}>{money(available)}</Text>
              <Text style={styles.balanceFootnote}>
                Payout threshold: {money(PAYOUT_MINIMUM)}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={requestPayout}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.primaryButtonText}>Request demo payout</Text>
              </Pressable>
            </View>

            <Text style={styles.sectionTitle}>Performance</Text>
            <View style={styles.statsRow}>
              <StatCard label="Impressions" value={impressions.toLocaleString()} note="All time" />
              <StatCard label="Demo eCPM" value={money(DEMO_ECPM)} note="Per 1,000 views" />
            </View>

            <View style={styles.tipCard}>
              <Text style={styles.tipTitle}>How earnings are estimated</Text>
              <Text style={styles.bodyText}>
                Impressions / 1,000 x demo eCPM. Real rates depend on the ad
                network and are not represented by this estimate.
              </Text>
            </View>
          </>
        )}

        {tab === 'Ad units' && (
          <>
            <Text style={styles.bodyText}>
              Create demo placements and record sample impressions. A real ad
              network SDK is not connected.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={createPlacement}
              style={({ pressed }) => [
                styles.primaryButton,
                styles.createButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>Create test placement</Text>
            </Pressable>
            {placements.map((placement) => (
              <View key={placement.id} style={styles.placementCard}>
                <View style={styles.placementHeading}>
                  <View>
                    <Text style={styles.placementName}>{placement.name}</Text>
                    <Text style={styles.placementFormat}>{placement.format} · Test unit</Text>
                  </View>
                  <View style={styles.liveBadge}>
                    <Text style={styles.liveBadgeText}>TEST</Text>
                  </View>
                </View>
                <Text selectable style={styles.placementId}>{placement.id}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Simulate 1,000 impressions for ${placement.name}`}
                  onPress={simulateImpressions}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.secondaryButtonText}>Simulate 1,000 impressions</Text>
                </Pressable>
              </View>
            ))}
          </>
        )}

        {tab === 'Payouts' && (
          <>
            <View style={styles.payoutSummary}>
              <Text style={styles.statLabel}>Available demo balance</Text>
              <Text style={styles.balanceAmount}>{money(available)}</Text>
              <Text style={styles.bodyText}>
                Requests are submitted to the backend for manual review. Minimum: {money(PAYOUT_MINIMUM)}.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={requestPayout}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.primaryButtonText}>Request demo payout</Text>
              </Pressable>
            </View>
            <Text style={styles.sectionTitle}>Request history</Text>
            {payouts.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>No payout requests yet</Text>
                <Text style={styles.bodyText}>
                  When your demo balance reaches the minimum, you can create a simulated request.
                </Text>
              </View>
            ) : (
              payouts.map((payout) => (
                <View key={payout.id} style={styles.historyRow}>
                  <View>
                    <Text style={styles.placementName}>{payout.status}</Text>
                    <Text style={styles.placementFormat}>{payout.date}</Text>
                  </View>
                  <Text style={styles.historyAmount}>{money(payout.amount)}</Text>
                </View>
              ))
            )}
          </>
        )}
        {tab === 'Account' && (
          <View style={styles.accountCard}>
            {account ? (
              <>
                <Text style={styles.sectionTitle}>Signed in</Text>
                <Text style={styles.bodyText}>{account.email}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={logoutAccount}
                  style={({ pressed }) => [styles.logoutButton, pressed && styles.pressed]}
                >
                  <Text style={styles.secondaryButtonText}>Sign out</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.sectionTitle}>Backend account</Text>
                <TextInput
                  accessibilityLabel="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  onChangeText={setEmail}
                  placeholder="Email"
                  style={styles.input}
                  value={email}
                />
                <TextInput
                  accessibilityLabel="Password"
                  autoCapitalize="none"
                  autoComplete="password"
                  onChangeText={setPassword}
                  placeholder="Password"
                  secureTextEntry
                  style={styles.input}
                  value={password}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={loginAccount}
                  style={({ pressed }) => [styles.primaryButton, styles.accountButton, pressed && styles.pressed]}
                >
                  <Text style={styles.accountButtonText}>Sign in</Text>
                </Pressable>
                <View style={styles.policyRow}>
                  <Pressable
                    accessibilityLabel="I agree to the End User Licence Agreement"
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: licenseAccepted }}
                    onPress={() => setLicenseAccepted((accepted) => !accepted)}
                    style={styles.policyCheckButton}
                  >
                    <View style={[styles.policyCheck, licenseAccepted && styles.policyCheckSelected]}>
                      {licenseAccepted ? <Text style={styles.policyCheckMark}>✓</Text> : null}
                    </View>
                  </Pressable>
                  <Text style={styles.policyText}>
                    I agree to the{' '}
                    <Text accessibilityRole="link" onPress={() => openLegalPage('/license')} style={styles.policyLink}>
                      End User Licence Agreement
                    </Text>.
                  </Text>
                </View>
                <View style={styles.policyRow}>
                  <Pressable
                    accessibilityLabel="I have read the Privacy Notice"
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: privacyAcknowledged }}
                    onPress={() => setPrivacyAcknowledged((acknowledged) => !acknowledged)}
                    style={styles.policyCheckButton}
                  >
                    <View style={[styles.policyCheck, privacyAcknowledged && styles.policyCheckSelected]}>
                      {privacyAcknowledged ? <Text style={styles.policyCheckMark}>✓</Text> : null}
                    </View>
                  </Pressable>
                  <Text style={styles.policyText}>
                    I have read the{' '}
                    <Text accessibilityRole="link" onPress={() => openLegalPage('/privacy')} style={styles.policyLink}>
                      Privacy Notice
                    </Text>.
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={registerAccount}
                  style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                >
                  <Text style={styles.secondaryButtonText}>Create account</Text>
                </Pressable>
              </>
            )}
          </View>
        )}

        <Text style={styles.footer}>
          Custardpay · Google AdMob integration · Manual payout review
        </Text>
        <Text style={styles.footerLegal}>
          <Text accessibilityRole="link" onPress={() => openLegalPage('/privacy')} style={styles.policyLink}>Privacy Notice</Text>
          {' · '}
          <Text accessibilityRole="link" onPress={() => openLegalPage('/license')} style={styles.policyLink}>Licence Agreement</Text>
        </Text>
      </ScrollView>

      <View style={styles.tabBar} accessibilityRole="tablist">
        {['Overview', 'Ad units', 'Payouts', 'Account'].map((item) => (
          <TabButton
            key={item}
            label={item}
            active={tab === item}
            onPress={() => setTab(item)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: '#F5F7FB' },
  content: { paddingHorizontal: 20, paddingTop: 58, paddingBottom: 28 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F5F7FB' },
  loadingText: { marginTop: 12, color: '#667085', fontSize: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  eyebrow: { color: '#65708A', fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginBottom: 6 },
  title: { color: '#182230', fontSize: 28, fontWeight: '800' },
  avatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5EBFF' },
  avatarText: { color: '#3157D5', fontSize: 18, fontWeight: '800' },
  demoNotice: { padding: 14, borderRadius: 14, backgroundColor: '#FFF5DB', borderWidth: 1, borderColor: '#F6E2A6', marginBottom: 18 },
  noticeTitle: { color: '#795B08', fontWeight: '800', fontSize: 13, marginBottom: 4 },
  noticeText: { color: '#725F2B', fontSize: 12, lineHeight: 18 },
  errorText: { color: '#B42318', marginBottom: 12, fontSize: 13 },
  balanceCard: { backgroundColor: '#243FA8', borderRadius: 22, padding: 22, marginBottom: 26 },
  balanceLabel: { color: '#D7DFFF', fontSize: 14, fontWeight: '600' },
  balanceAmount: { color: '#FFFFFF', fontSize: 38, fontWeight: '800', marginTop: 7 },
  balanceFootnote: { color: '#D7DFFF', fontSize: 12, marginTop: 4 },
  primaryButton: { minHeight: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', marginTop: 20, paddingHorizontal: 16 },
  primaryButtonText: { color: '#243FA8', fontWeight: '800', fontSize: 14 },
  pressed: { opacity: 0.75 },
  sectionTitle: { color: '#182230', fontWeight: '800', fontSize: 18, marginBottom: 13, marginTop: 8 },
  statsRow: { flexDirection: 'row', gap: 12 },
  statCard: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E9EDF4' },
  statLabel: { color: '#667085', fontSize: 12, fontWeight: '600' },
  statValue: { color: '#182230', fontSize: 22, fontWeight: '800', marginTop: 8 },
  statNote: { color: '#98A2B3', fontSize: 11, marginTop: 5 },
  tipCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 17, marginTop: 16, borderWidth: 1, borderColor: '#E9EDF4' },
  tipTitle: { color: '#182230', fontSize: 14, fontWeight: '800', marginBottom: 7 },
  bodyText: { color: '#667085', fontSize: 13, lineHeight: 20, marginBottom: 12 },
  createButton: { backgroundColor: '#3157D5', marginTop: 4, marginBottom: 16 },
  placementCard: { backgroundColor: '#FFFFFF', borderRadius: 17, padding: 16, marginTop: 12, borderWidth: 1, borderColor: '#E9EDF4' },
  placementHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  placementName: { color: '#182230', fontWeight: '800', fontSize: 14 },
  placementFormat: { color: '#667085', fontSize: 12, marginTop: 5 },
  liveBadge: { backgroundColor: '#EEF2FF', paddingVertical: 5, paddingHorizontal: 9, borderRadius: 8 },
  liveBadgeText: { color: '#3157D5', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  placementId: { color: '#667085', backgroundColor: '#F5F7FB', padding: 10, borderRadius: 8, overflow: 'hidden', fontSize: 11, marginTop: 14 },
  secondaryButton: { minHeight: 44, borderRadius: 11, borderWidth: 1, borderColor: '#D8DEEA', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  secondaryButtonText: { color: '#3157D5', fontWeight: '700', fontSize: 13 },
  payoutSummary: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 18, borderWidth: 1, borderColor: '#E9EDF4', marginBottom: 24 },
  emptyState: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, borderWidth: 1, borderColor: '#E9EDF4' },
  emptyTitle: { color: '#182230', fontSize: 14, fontWeight: '800', marginBottom: 8 },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginTop: 10, borderWidth: 1, borderColor: '#E9EDF4' },
  historyAmount: { color: '#182230', fontWeight: '800', fontSize: 15 },
  footer: { color: '#98A2B3', fontSize: 11, textAlign: 'center', marginTop: 26 },
  accountCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 18, borderWidth: 1, borderColor: '#E9EDF4' },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: '#D8DEEA', backgroundColor: '#F8FAFC', paddingHorizontal: 14, marginBottom: 12, color: '#182230' },
  accountButton: { backgroundColor: '#3157D5', marginTop: 4, marginBottom: 12 },
  accountButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  policyRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 10 },
  policyCheckButton: { marginRight: 9 },
  policyCheck: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 5, borderWidth: 1, borderColor: '#98A2B3' },
  policyCheckSelected: { borderColor: '#3157D5', backgroundColor: '#3157D5' },
  policyCheckMark: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  policyText: { flex: 1, color: '#667085', fontSize: 12, lineHeight: 18 },
  policyLink: { color: '#3157D5', textDecorationLine: 'underline' },
  footerLegal: { marginTop: 7, color: '#667085', fontSize: 11, textAlign: 'center' },
  logoutButton: { minHeight: 44, borderRadius: 11, borderWidth: 1, borderColor: '#D8DEEA', alignItems: 'center', justifyContent: 'center' },
  tabBar: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E9EDF4', paddingBottom: 18, paddingTop: 9 },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42 },
  tabLabel: { color: '#98A2B3', fontSize: 12, fontWeight: '700' },
  activeTabLabel: { color: '#3157D5' },
});
