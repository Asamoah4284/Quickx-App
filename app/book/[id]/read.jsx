import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ScreenCapture from 'expo-screen-capture';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Linking, Platform, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/EmptyState';
import { Button, Card, Icon, Loading, Row, Txt } from '@/components/ui/kit';
import { Page } from '@/components/ui/Page';
import { API_BASE } from '@/constants/api';
import { layout, t } from '@/constants/theme';
import { useAppState } from '@/context/AppState';
import { fetchBookContent, fetchBookReader } from '@/utils/catalog';
import { formatPriceCedi } from '@/utils/format';
import { openExternalUrl } from '@/utils/openUrl';
import { themed } from '@/utils/themedStyles';

const A4 = 1.414;

/**
 * Screenshots and screen recordings come out blank while this is on screen
 * (Android: FLAG_SECURE, also blanks the recent-apps preview; iOS 13+). Native only.
 */
function NoScreenCapture() {
  ScreenCapture.usePreventScreenCapture('book-reader');
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    ScreenCapture.enableAppSwitcherProtectionAsync(0.9).catch(() => {});
    return () => {
      ScreenCapture.disableAppSwitcherProtectionAsync().catch(() => {});
    };
  }, []);
  return null;
}

/** One page picture, loaded with the reader's session and never kept on the phone. */
function BookPage({ uri, token, ratio, onRatio, n }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return (
    <View style={[styles.page, { aspectRatio: 1 / ratio }]}>
      {failed ? (
        <View style={styles.pageMsg}>
          <Button
            variant="secondary"
            size="sm"
            label={`Reload page ${n}`}
            onPress={() => {
              setFailed(false);
              setAttempt((a) => a + 1);
            }}
          />
        </View>
      ) : (
        <Image
          key={attempt}
          source={{ uri, headers: { Authorization: `Bearer ${token}` }, cacheKey: `${uri}#${attempt}` }}
          cachePolicy="none"
          contentFit="contain"
          style={StyleSheet.absoluteFill}
          transition={120}
          onLoad={(e) => {
            const { width, height } = e.source || {};
            if (width && height) onRatio(height / width);
          }}
          onError={() => setFailed(true)}
          accessibilityLabel={`Page ${n}`}
        />
      )}
    </View>
  );
}

export default function BookReaderScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { token, requireSignIn } = useAppState();
  const [info, setInfo] = useState(null);
  const [problem, setProblem] = useState(null);
  const [ratio, setRatio] = useState(A4);
  const [current, setCurrent] = useState(1);
  const signedIn = Boolean(token && token !== 'local');

  useEffect(() => {
    if (!signedIn) return undefined;
    let alive = true;
    setProblem(null);
    fetchBookReader(String(id), token)
      .then((data) => alive && setInfo(data))
      .catch((err) => alive && setProblem({ code: err.code, message: err.message }));
    return () => {
      alive = false;
    };
  }, [id, token, signedIn]);

  const onRatio = useCallback((r) => setRatio((prev) => (Math.abs(prev - r) > 0.01 ? r : prev)), []);
  const onViewable = useCallback(({ viewableItems }) => {
    if (viewableItems?.[0]?.item) setCurrent(viewableItems[0].item);
  }, []);

  if (!signedIn) {
    return (
      <Page back title="Read">
        <EmptyState icon="book-open" title="Create a free account to read" subtitle="Sign up or sign in, then the book opens here.">
          <Button label="Sign up free" onPress={() => requireSignIn('Create a free account to read this book.')} />
        </EmptyState>
      </Page>
    );
  }

  if (problem) {
    const mustBuy = problem.code === 'BUY_TO_READ';
    return (
      <Page back title="Read">
        <EmptyState
          icon={mustBuy ? 'lock' : 'alert-circle'}
          title={mustBuy ? 'Buy this book to read it' : 'Could not open this book'}
          subtitle={mustBuy ? undefined : problem.message}>
          <Button label="View book" onPress={() => router.replace(`/book/${id}`)} />
        </EmptyState>
      </Page>
    );
  }

  if (!info) {
    return (
      <Page back title="Read">
        <Loading label="Opening the book" />
      </Page>
    );
  }

  const pages = Array.from({ length: info.allowedPages }, (_, i) => i + 1);
  const moreToBuy = info.allowedPages < info.pageCount;

  const openPdf = async () => {
    try {
      const book = await fetchBookContent(String(id), token);
      if (book.fileUrl) await openExternalUrl(book.fileUrl).catch(() => Linking.openURL(book.fileUrl));
    } catch {
      // the reader still works
    }
  };

  return (
    <Page back title={info.title} subtitle={info.author ? `by ${info.author}` : undefined} scroll={false}>
      {Platform.OS !== 'web' ? <NoScreenCapture /> : null}
      <FlatList
        data={pages}
        keyExtractor={(n) => String(n)}
        renderItem={({ item }) => (
          <BookPage n={item} token={token} ratio={ratio} onRatio={onRatio} uri={`${API_BASE}/books/${id}/pages/${item}`} />
        )}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        initialNumToRender={2}
        windowSize={5}
        maxToRenderPerBatch={2}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 40 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 90 }}
        ListHeaderComponent={
          info.access === 'owned' ? (
            <Button variant="secondary" size="sm" icon="download" label="Open the PDF file" onPress={openPdf} style={{ marginBottom: 12, alignSelf: 'flex-start' }} />
          ) : (
            <Row gap={8} style={{ marginBottom: 12 }}>
              <Icon name="book-open" size={15} color={t.fgMuted} />
              <Txt size={13} color={t.fgMuted} style={{ flex: 1 }}>
                {info.access === 'full' ? 'Free to read in the app.' : `The first ${info.allowedPages} pages are free.`} Screenshots are turned off.
              </Txt>
            </Row>
          )
        }
        ListFooterComponent={
          moreToBuy ? (
            <Card style={{ marginTop: layout.section, alignItems: 'center', gap: 8 }}>
              <Icon name="lock" size={22} color={t.brand300} />
              <Txt size={18} weight="bold" center>
                {`You've read the free ${info.allowedPages} pages`}
              </Txt>
              <Txt size={14} color={t.fgMuted} center>
                {`${info.pageCount - info.allowedPages} more pages. Buy the book to keep reading${info.price ? ` for ${formatPriceCedi(info.price)}` : ''}.`}
              </Txt>
              <Button size="lg" label="Buy the book" onPress={() => router.replace(`/book/${id}`)} style={{ alignSelf: 'stretch', marginTop: 6 }} />
            </Card>
          ) : null
        }
      />
      <View pointerEvents="none" style={styles.counter}>
        <Txt size={12} weight="bold" tabular>
          {`Page ${Math.min(current, info.pageCount)} of ${info.pageCount}${info.access === 'preview' ? ` · ${info.allowedPages} free` : ''}`}
        </Txt>
      </View>
    </Page>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    page: {
      width: '100%',
      backgroundColor: '#ffffff',
      borderRadius: 12,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.line,
    },
    pageMsg: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    counter: {
      position: 'absolute',
      bottom: 24,
      alignSelf: 'center',
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: t.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.lineStrong,
    },
  })
);
