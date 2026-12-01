import { useState, type ReactNode } from 'react';
import { Platform, ScrollView, Share, View } from 'react-native';
import { TextInput } from '../../components/TextInput';
import { Pressable } from '../../components/Pressable';
import Text from '../../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import { backendEnabled } from '../../data/backend';
import { reportDetails } from '../../data/problemReports';
import Btn from '../../components/Btn';
import ListRow from '../../components/Row';
import Sheet from '../../components/Sheet';
import SmallCaps from '../../components/SmallCaps';
import { colors, shape, space } from '../../design/tokens';
import { display, fontFamily, type } from '../../design/typography';
import { useOnboarding } from '../onboarding/store';
import { SheetTitle, Toggle } from '../share/ui';
import { useScreenshotFeedback } from '../feedback/screenshot';
import { signInWithApple, type AppleSignIn } from '../auth/appleSignIn';
import { Note } from '../onboarding/ui';
import { libraryLifts } from './liftsCsv';
import { LANGUAGE_NAMES, LOCALES, t, type Language } from '../../i18n';
import { accountRepository, signOutOfAccount, useAccountView, type DataExport } from './account';
import { UNIT_LABELS, settingsOf, useSettings } from './settings';

type Nav = { onDemo?: () => void; onWhatIsStored: () => void; onDeleteAccount: () => void; onPlan: () => void; onReport: () => void; onWhatsNew: () => void; onReplayWelcome?: () => void; onInvite?: () => void };
type Picker = 'name' | 'language' | 'units' | null;

function options<T extends string>(labels: Record<T, string>): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}

function pickers() {
  return {
    units: options(UNIT_LABELS),
  };
}

export async function shareExport(bundle: DataExport): Promise<void> {
  const json = JSON.stringify(bundle, null, 2);
  if (Platform.OS !== 'ios') {
    await Share.share({ title: 'catchline-data.json', message: json });
    return;
  }
  const file = new File(Paths.cache, 'catchline-data.json');
  file.create({ overwrite: true });
  file.write(json);
  await Share.share({ url: file.uri });
}

export async function exportMyData(send: (bundle: DataExport) => Promise<void> = shareExport): Promise<void> {
  // units: the onboarding store is the one the You row and the weight on a lift read
  const settings = { ...settingsOf(useSettings.getState()), units: useOnboarding.getState().units };
  await send(await accountRepository.exportAllData(settings, libraryLifts()));
}

export default function YouScreen({
  nav,
  exportData = shareExport,
  signIn = signInWithApple,
  signOut = signOutOfAccount,
}: {
  nav: Nav;
  exportData?: (bundle: DataExport) => Promise<void>;
  signIn?: () => Promise<AppleSignIn>;
  signOut?: () => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const account = useAccountView();
  const settings = useSettings();
  const shotPrompt = useScreenshotFeedback((s) => s.enabled);
  const units = useOnboarding((s) => s.units);
  const PICKERS = pickers();
  const [picker, setPicker] = useState<Picker>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [signInFailed, setSignInFailed] = useState(false);

  const close = () => setPicker(null);
  const doExport = () => exportMyData(exportData);
  const doSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setSignInFailed(false);
    try {
      await signIn();
    } catch {
      setSignInFailed(true);
    } finally {
      setAuthBusy(false);
    }
  };
  const doSignOut = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await signOut();
    } catch {
      // offline: still signed in, and the row is there to try again
    } finally {
      setAuthBusy(false);
    }
  };
  const live = backendEnabled();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="you-screen">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + space.s7, paddingHorizontal: space.gutter, paddingBottom: 120 }}>
        <Text style={[display(36), { color: colors.text, marginBottom: space.s2 }]}>{t('you.title')}</Text>
        {account && live && account.anonymous ? (
          <Row title={account.line} bold sub={t('you.signInWithApple')} right={<Value>›</Value>} onPress={doSignIn} testID="row-profile" />
        ) : account && live ? (
          <Row title={account.name ?? account.line} bold sub={account.name ? account.line : undefined} right={null} testID="row-profile" />
        ) : account?.name ? (
          <Row
            title={account.name}
            bold
            sub={account.line}
            right={<Value>{t('you.edit')}</Value>}
            onPress={() => setPicker('name')}
            testID="row-profile"
          />
        ) : account ? (
          <Row title={account.line} bold right={null} testID="row-profile" />
        ) : null}
        {signInFailed ? <Note blocked testID="sign-in-failed" style={{ marginVertical: space.s2 }}>{t('you.signInFailed')}</Note> : null}
        {account ? (
          <Row
            title={t('you.plan')}
            sub={account.plan}
            right={account.founding ? <FoundingBadge /> : <Value>›</Value>}
            onPress={nav.onPlan}
            testID="row-plan"
          />
        ) : null}
        {account && live && nav.onInvite ? (
          <Row title={t('invite.row')} sub={t('invite.rowSub')} right={<Value>›</Value>} onPress={nav.onInvite} testID="row-invite" />
        ) : null}
        {/* 4.0 (owner, 13-11: too many things going): settings that still do something, privacy, help */}
        <Section>{t('you.section.settings')}</Section>
        <Row title={t('you.units')} right={<Value>{UNIT_LABELS[units]}</Value>} onPress={() => setPicker('units')} testID="row-units" />
        <Row
          title={t('you.language')}
          right={<Value>{languageLabel(settings.language)}</Value>}
          onPress={() => setPicker('language')}
          testID="row-language"
        />
        <Row
          title={t('you.haptics')}
          checked={settings.haptics}
          onPress={() => settings.set('haptics', !settings.haptics)}
          right={<Toggle value={settings.haptics} onChange={(v) => settings.set('haptics', v)} testID="toggle-haptics" />}
          testID="row-haptics"
        />
        <Section>{t('you.section.privacy')}</Section>
        <Row title={t('you.whatIsStored')} right={<Value>›</Value>} onPress={nav.onWhatIsStored} testID="row-stored" />
        <Row title={t('you.exportAll')} right={<Value>›</Value>} onPress={doExport} testID="row-export" />
        {account && live && !account.anonymous ? (
          <Row title={t('you.signOut')} sub={t('you.signOutSub')} right={<Value>›</Value>} onPress={doSignOut} testID="row-sign-out" />
        ) : null}
        <Row title={t('you.deleteAccount')} right={<Value>›</Value>} onPress={nav.onDeleteAccount} testID="row-delete" />
        <Section>{t('you.section.help')}</Section>
        <Row title={t('you.reportProblem')} right={<Value>›</Value>} onPress={nav.onReport} testID="row-report" />
        <Row
          title={t('you.shot.toggle')}
          sub={t('you.shot.toggleSub')}
          checked={shotPrompt}
          onPress={() => useScreenshotFeedback.getState().setEnabled(!shotPrompt)}
          right={<Toggle value={shotPrompt} onChange={(v) => useScreenshotFeedback.getState().setEnabled(v)} testID="toggle-screenshot" />}
          testID="row-screenshot"
        />
        {nav.onReplayWelcome ? (
          <Row title={t('you.replayWelcome')} right={<Value>›</Value>} onPress={nav.onReplayWelcome} testID="row-replay-welcome" />
        ) : null}
        <Row title={t('you.whatsNew')} right={<Value>›</Value>} onPress={nav.onWhatsNew} last testID="row-whats-new" />
        <BuildLine />
        <Text style={{ color: colors.text2, ...type.readout, paddingTop: space.s5 }} testID="you-made-by">
          {t('you.madeBy')}
        </Text>
      </ScrollView>
      {/* rows scroll under the clock and the battery otherwise */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.bg }} testID="you-status-cover" />

      {picker === 'name' && account?.name && !live ? (
        <NameSheet
          initial={account.name}
          onSave={async (name) => {
            await accountRepository.rename(name);
            close();
          }}
          onClose={close}
        />
      ) : null}
      {picker === 'units' ? (
        <OptionSheet title={t('you.units')} options={PICKERS.units} value={units} onPick={(v) => {
            useOnboarding.getState().setUnits(v);
            settings.set('units', v);
            close();
          }} onClose={close} />
      ) : null}
      {picker === 'language' ? (
        <OptionSheet
          title={t('you.language')}
          options={languageOptions()}
          value={settings.language}
          onPick={(v) => {
            close();
            settings.set('language', v);
          }}
          onClose={close}
        />
      ) : null}
    </View>
  );
}

function languageLabel(language: Language): string {
  return language === 'system' ? t('you.languageSystem') : LANGUAGE_NAMES[language];
}

function languageOptions(): { value: Language; label: string }[] {
  return (['system', ...LOCALES] as Language[]).map((value) => ({ value, label: languageLabel(value) }));
}

function Section({ children }: { children: string }) {
  return <SmallCaps size={12} style={{ paddingTop: space.s4, paddingBottom: space.s1 }}>{children}</SmallCaps>;
}

function Value({ children }: { children: string }) {
  return <Text style={{ color: colors.text2, ...type.body }}>{children}</Text>;
}

function FoundingBadge() {
  return (
    <View testID="founding-badge" style={{ height: 28, paddingHorizontal: 10, borderWidth: 1, borderColor: colors.flare, ...shape.control, justifyContent: 'center' }}>
      <SmallCaps size={11} color={colors.text}>{t('you.founding')}</SmallCaps>
    </View>
  );
}

// value: a setting too long for the right column (the reminder's days and
// time) sits under the title instead, so the title never wraps.
function Row({
  title,
  value,
  sub,
  right,
  bold,
  muted,
  last,
  checked,
  onPress,
  testID,
}: {
  title: string;
  value?: string;
  sub?: string;
  right: ReactNode;
  bold?: boolean;
  muted?: boolean;
  last?: boolean;
  // a row with a switch: VoiceOver reads the whole row as the switch, with its state, and a double tap flips it
  checked?: boolean;
  onPress?: () => void;
  testID?: string;
}) {
  return (
    <ListRow
      onPress={onPress}
      disabled={!onPress}
      testID={testID}
      accessibilityRole={checked !== undefined ? 'switch' : onPress ? 'button' : undefined}
      accessibilityState={checked !== undefined ? { checked } : undefined}
      divider={last ? 'none' : 'bottom'}
      style={({ pressed }) => ({ minHeight: 48, paddingVertical: space.s2, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ color: muted ? colors.text2 : colors.text, ...type.body, fontFamily: bold ? fontFamily.bodyBold : fontFamily.body }}>
          {title}
        </Text>
        {value ? <Value>{value}</Value> : null}
        {sub ? <Text style={{ color: colors.text2, ...type.small }}>{sub}</Text> : null}
      </View>
      {right}
    </ListRow>
  );
}

function SheetFrame({ children, onClose, testID }: { children: ReactNode; onClose: () => void; testID?: string }) {
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} testID={testID}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: colors.scrim }} accessibilityLabel={t('you.close')} testID="sheet-scrim" />
      <Sheet gap={12}>{children}</Sheet>
    </View>
  );
}

function OptionSheet<T extends string>({
  title,
  options: opts,
  value,
  onPick,
  onClose,
}: {
  title: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onPick: (v: T) => void;
  onClose: () => void;
}) {
  return (
    <SheetFrame onClose={onClose} testID="option-sheet">
      <SheetTitle size={20}>{title}</SheetTitle>
      <View style={{ borderTopWidth: 1, borderTopColor: colors.hairline }}>
        {opts.map((o) => (
          <ListRow
            key={o.value}
            onPress={() => onPick(o.value)}
            testID={`pick-${o.value}`}
            accessibilityRole="button"
            accessibilityState={{ selected: o.value === value }}
            style={{ paddingVertical: 14 }}
          >
            <Text style={{ color: colors.text, ...type.body, fontFamily: o.value === value ? fontFamily.bodyBold : fontFamily.body }}>
              {o.label}
            </Text>
            {o.value === value ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.text }} /> : null}
          </ListRow>
        ))}
      </View>
    </SheetFrame>
  );
}


function NameSheet({ initial, onSave, onClose }: { initial: string; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(initial);
  const valid = name.trim().length > 0;
  return (
    <SheetFrame onClose={onClose} testID="name-sheet">
      <SheetTitle size={20}>{t('you.yourName')}</SheetTitle>
      <TextInput
        value={name}
        onChangeText={setName}
        autoFocus
        testID="name-input"
        style={{
          height: 52,
          borderWidth: 1,
          borderColor: colors.text,
          ...shape.control,
          paddingHorizontal: space.s3,
          color: colors.text,
          fontFamily: fontFamily.body,
          // design-ok: TextInput, a lineHeight shifts the caret and text on iOS
          fontSize: 17,
        }}
      />
      <Btn onPress={() => (valid ? onSave(name.trim()) : undefined)} testID="name-save">
        {t('you.save')}
      </Btn>
    </SheetFrame>
  );
}

// The exact build a tester runs (the same line Report a problem sends), always visible at the bottom of You.
function BuildLine() {
  const { appVersion, updateId, device } = reportDetails();
  return (
    <Text style={{ color: colors.text2, ...type.readout, paddingTop: space.s4 }} selectable testID="you-build">
      {t('you.build', { version: appVersion, update: updateId, device })}
    </Text>
  );
}
