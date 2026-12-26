import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Alert, Animated, Dimensions, Easing, Image,
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View,
} from 'react-native';
import Svg, { Ellipse, Polyline, Circle as SvgCircle, Line as SvgLine } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold,
  Nunito_800ExtraBold, Nunito_900Black, useFonts,
} from '@expo-google-fonts/nunito';
import {
  ArrowLeft, BicepsFlexed, Calendar, ChartColumn, ChevronDown, ChevronLeft,
  ChevronRight, CircleDot, Dumbbell, FileDown, Flame, Footprints, Grab,
  HeartPulse, House, Lock, LogOut, Pencil, PersonStanding, Plus, Repeat2,
  Ruler, Scale, Search, Settings, Trash2, TrendingUp, Triangle,
  UtensilsCrossed, X, type LucideIcon,
} from 'lucide-react-native';
import { CATEGORIES, EXERCISE_SUGGESTIONS, FOOD_CATALOG } from './lib/catalog';
import { buildReport, generateReportPdf } from './lib/report';
import { isMealLocked, streakDays, workoutGroupDoneOn } from './lib/rules';
import {
  GOALS, burnSoFar, calorieEstimate, isCardioExerciseName,
} from './lib/calories';
import {
  currentUser, deleteRow, loadData, persistCustomFood, persistMeal,
  persistMealLock, persistMeasurement, persistProfile, persistWeight,
  persistWorkout, signIn, signOut, signUp, type SessionUser,
} from './lib/store';
import { supabaseConfigured } from './lib/supabase';
import {
  MONTHS, addDays, fmt, fmtDate, num, todayISO, uid,
  type AppData, type Food, type Goal, type MealType, type Measurement, type Sex,
  type Workout,
} from './lib/types';

const INTRO = [
  {
    image: require('../assets/intro-balanca.jpg'),
    title: 'Cadastre suas medidas',
    text: 'Comece pelo básico (peso, altura e idade) e, se quiser, complete com suas medidas em cm.',
  },
  {
    image: require('../assets/intro-academia.jpg'),
    title: 'Dados iniciais',
    text: 'Escolha seu sexo e informe idade, peso (kg) e altura (cm). Leva menos de 1 minuto.',
  },
  {
    image: require('../assets/intro-caminhao.jpg'),
    title: 'Medidas corporais',
    text: 'Cintura, abdômen, quadril, pescoço, braço, coxa e panturrilha (em cm).',
  },
];

type Tab = 'home' | 'treinos' | 'refeicoes' | 'evolucao' | 'relatorio';
type Stage = 'loading' | 'intro' | 'auth' | 'initial' | 'measures' | 'app';

const MEALS: { key: MealType; label: string }[] = [
  { key: 'cafe', label: 'Café da manhã' },
  { key: 'almoco', label: 'Almoço' },
  { key: 'janta', label: 'Janta' },
];

// Animações copiadas do oficial (theme.css):
// .rise = vanfit-rise 0.35s ease both (opacity 0->1, translateY 14px->0)
// .pop  = vanfit-pop 0.28s ease both (opacity 0->1, translateY 24px scale .98->1)
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduceMotion = v; }).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduceMotion = v; });

function Rise(props: { children: React.ReactNode; style?: object }) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (!reduceMotion) {
      Animated.timing(v, { toValue: 1, duration: 350, easing: Easing.ease, useNativeDriver: true }).start();
    }
  }, [v]);
  return (
    <Animated.View
      style={[props.style, {
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
      }]}
    >
      {props.children}
    </Animated.View>
  );
}

function Pop(props: { children: React.ReactNode; style?: object }) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (!reduceMotion) {
      Animated.timing(v, { toValue: 1, duration: 280, easing: Easing.ease, useNativeDriver: true }).start();
    }
  }, [v]);
  return (
    <Animated.View
      style={[props.style, {
        opacity: v,
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) },
        ],
      }]}
    >
      {props.children}
    </Animated.View>
  );
}

// active:scale-[0.98] do oficial
const pressScale = ({ pressed }: { pressed: boolean }) =>
  pressed && !reduceMotion ? { transform: [{ scale: 0.98 }] } : undefined;

// Sheet inferior do oficial: fundo escurecido, folha branca rounded-t-36px, X 20px, animação .pop
function Sheet(props: {
  visible: boolean; onClose: () => void; children: React.ReactNode;
}) {
  return (
    <Modal visible={props.visible} transparent animationType="none" onRequestClose={props.onClose}>
      <Pressable style={s.sheetBackdrop} onPress={props.onClose}>
        <Pop style={s.sheetWrap}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <Pressable style={s.sheetClose} onPress={props.onClose} accessibilityLabel="Fechar">
              <X size={20} color={INK} strokeWidth={2.6} />
            </Pressable>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheetScroll}>
              {props.children}
            </ScrollView>
          </Pressable>
        </Pop>
      </Pressable>
    </Modal>
  );
}

function BounceDumbbell() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: -14, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 450, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View style={{ transform: [{ translateY: v }], marginBottom: 18 }}>
      <Dumbbell size={54} color="#fff" strokeWidth={2.2} />
    </Animated.View>
  );
}

export default function VanFitApp() {
  const [fontsLoaded] = useFonts({
    Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold,
    Nunito_800ExtraBold, Nunito_900Black,
  });
  const [stage, setStage] = useState<Stage>('loading');
  const [introStep, setIntroStep] = useState(0);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [data, setData] = useState<AppData | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [busy, setBusy] = useState(false);
  // tocar numa categoria na home abre o editor (ou a edição, se já feita hoje)
  const [workoutRequest, setWorkoutRequest] = useState<
    { category: string; workoutId: string | null } | null
  >(null);

  const enter = useCallback(async (u: SessionUser) => {
    const d = await loadData(u);
    setUser(u);
    setData(d);
    setStage(!d.profile.onboarded ? 'initial' : 'app');
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const u = await currentUser();
        if (u) await enter(u);
        else setStage('intro');
      } catch {
        setStage('intro');
      }
    })();
  }, [enter]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Ops', e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  if (stage === 'loading' || !fontsLoaded) {
    return (
      <View style={[s.root, s.center]}>
        <BounceDumbbell />
        <Text style={s.logo}>VanFit</Text>
      </View>
    );
  }

  if (stage === 'intro') {
    const step = INTRO[introStep];
    return (
      <SafeAreaView style={s.rootDark}>
        <View style={s.introWrap}>
          <Rise key={introStep} style={s.introCenter}>
            <Image source={step.image} style={s.introImage} resizeMode="cover" />
            <Text style={s.introTitle}>{step.title}</Text>
            <Text style={s.introText}>{step.text}</Text>
            <View style={s.dots}>
              {INTRO.map((_, i) => (
                <View key={i} style={[s.dot, i === introStep && s.dotActive]} />
              ))}
            </View>
          </Rise>
          <View style={s.rowGap}>
            <Pressable
              style={({pressed})=>[s.btnIntroBack, s.flex1, pressScale({pressed})]}
              onPress={() => introStep > 0 && setIntroStep(introStep - 1)}
            >
              <Text style={s.btnIntroBackText}>Voltar</Text>
            </Pressable>
            <Pressable
              style={({pressed})=>[s.btnIntroNext, s.flex1, pressScale({pressed})]}
              onPress={() => (introStep < 2 ? setIntroStep(introStep + 1) : setStage('auth'))}
            >
              <Text style={s.btnIntroNextText}>{introStep < 2 ? 'Próximo' : 'Iniciar'}</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (stage === 'auth' || !user || !data) {
    return <AuthScreen busy={busy} run={run} onDone={enter} />;
  }

  if (stage === 'initial') {
    return (
      <InitialDataScreen
        name={data.profile.name}
        busy={busy}
        onSave={(sex, age, weightKg, heightCm) =>
          run(async () => {
            const next: AppData = {
              ...data,
              profile: { ...data.profile, sex, age, heightCm },
              weights: weightKg
                ? [...data.weights, { id: uid(), date: todayISO(), kg: weightKg }]
                : data.weights,
            };
            setData(next);
            await persistProfile(user, next);
            if (weightKg) await persistWeight(user, next, next.weights[next.weights.length - 1]);
            setStage('measures');
          })
        }
      />
    );
  }

  if (stage === 'measures') {
    const finish = (m: Measurement | null) =>
      run(async () => {
        const next: AppData = {
          ...data,
          profile: { ...data.profile, onboarded: true },
          measurements: m ? [...data.measurements, m] : data.measurements,
        };
        setData(next);
        await persistProfile(user, next);
        if (m) await persistMeasurement(user, next, m);
        setStage('app');
      });
    return <MeasuresForm title="Medidas corporais" stepLabel="Etapa 2 de 2" busy={busy} onSave={finish} onSkip={() => finish(null)} />;
  }

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <Rise key={tab} style={s.flex1}>
        {tab === 'home' && (
          <HomeScreen
            user={user} data={data} setData={setData} run={run} busy={busy}
            go={(t) => setTab(t)}
            openCategory={(category, workoutId) => {
              setWorkoutRequest({ category, workoutId });
              setTab('treinos');
            }}
            onSignOut={() => run(async () => { await signOut(); setUser(null); setData(null); setStage('intro'); setIntroStep(0); })}
          />
        )}
        {tab === 'treinos' && (
          <WorkoutsScreen
            user={user} data={data} setData={setData} run={run} busy={busy}
            request={workoutRequest} clearRequest={() => setWorkoutRequest(null)}
          />
        )}
        {tab === 'refeicoes' && <MealsScreen user={user} data={data} setData={setData} run={run} busy={busy} />}
        {tab === 'evolucao' && <EvolutionScreen user={user} data={data} setData={setData} run={run} busy={busy} />}
        {tab === 'relatorio' && <ReportScreen data={data} run={run} busy={busy} />}
      </Rise>
      <View style={s.tabBar}>
        {([
          ['home', 'Início', House], ['treinos', 'Treinos', Dumbbell],
          ['refeicoes', 'Refeições', UtensilsCrossed], ['evolucao', 'Evolução', TrendingUp],
          ['relatorio', 'Relatório', ChartColumn],
        ] as [Tab, string, LucideIcon][]).map(([key, label, Icon]) => (
          <Pressable
            key={key}
            onPress={() => setTab(key)}
            android_ripple={{ color: 'rgba(22,24,26,0.08)', borderless: false, radius: 32 }}
            style={({ pressed }) => [s.tabItem, pressed && s.tabItemPressed]}
          >
            <View style={[s.tabIconWrap, tab === key && s.tabIconWrapActive]}>
              <Icon size={20} color={tab === key ? '#fff' : '#6e7276'} strokeWidth={2.4} />
            </View>
            <Text style={[s.tabText, tab === key && s.tabTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

// ---------------- componentes base ----------------
function Field(props: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; keyboard?: 'default' | 'numeric' | 'email-address';
  secure?: boolean; suffix?: string;
}) {
  return (
    <View style={{ marginBottom: 20 }}>
      <Text style={s.label}>{props.label}</Text>
      <View style={s.inputRow}>
        <TextInput
          style={[s.input, s.flex1]}
          value={props.value}
          onChangeText={props.onChange}
          placeholder={props.placeholder}
          placeholderTextColor="#6e7276"
          keyboardType={props.keyboard ?? 'default'}
          secureTextEntry={props.secure}
          autoCapitalize={props.keyboard === 'email-address' ? 'none' : 'sentences'}
        />
        {props.suffix ? <Text style={s.suffix}>{props.suffix}</Text> : null}
      </View>
    </View>
  );
}

function Shell(props: {
  title: string; subtitle?: string; children: React.ReactNode;
  avatar?: boolean; onSubtitlePress?: () => void;
}) {
  const w = Dimensions.get('window').width;
  return (
    <SafeAreaView style={s.rootDark} edges={['top']}>
      <View style={s.domeWrap}>
        <ArrowLeft size={28} color="#fff" strokeWidth={2.8} style={s.backArrow} />
        {/* .sheet-curve oficial: border-radius 50% 72px — elipse SVG */}
        <Svg width={w} height={132} style={s.sheetCurve}>
          <Ellipse cx={w / 2} cy={132} rx={w / 2} ry={72} fill="#ffffff" />
        </Svg>
      </View>
      <View style={s.sheetBody}>
        {props.avatar && (
          <View style={s.avatarBox}>
            <Dumbbell size={52} color={INK} strokeWidth={2.2} />
          </View>
        )}
        <Text style={[s.shellTitle, props.avatar && { marginTop: 18 }]}>{props.title}</Text>
        {props.subtitle ? (
          <Pressable onPress={props.onSubtitlePress} disabled={!props.onSubtitlePress}>
            <Text style={s.shellSub}>{props.subtitle}</Text>
          </Pressable>
        ) : null}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.flex1}>
          <ScrollView contentContainerStyle={s.pageScroll} keyboardShouldPersistTaps="handled">
            <Rise>{props.children}</Rise>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </SafeAreaView>
  );
}

// ---------------- conta ----------------
function AuthScreen(props: {
  busy: boolean;
  run: (fn: () => Promise<void>) => Promise<void>;
  onDone: (u: SessionUser) => Promise<void>;
}) {
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');

  const submit = () =>
    props.run(async () => {
      if (!email.includes('@')) throw new Error('Digite um email válido.');
      if (password.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
      if (mode === 'signup') {
        if (!name.trim()) throw new Error('Digite seu nome.');
        if (password !== password2) throw new Error('As senhas não conferem.');
        await props.onDone(await signUp(name.trim(), email.trim(), password));
      } else {
        await props.onDone(await signIn(email.trim(), password));
      }
    });

  return (
    <Shell
      title={mode === 'signup' ? 'Crie sua conta' : 'Entre na sua conta'}
      subtitle={mode === 'signup' ? 'já tem conta? clique aqui' : 'ainda não tem conta? clique aqui'}
      onSubtitlePress={() => setMode(mode === 'signup' ? 'login' : 'signup')}
    >
      {mode === 'signup' && <Field label="Nome" value={name} onChange={setName} placeholder="Seu nome" />}
      <Field label="Email" value={email} onChange={setEmail} placeholder="voce@email.com" keyboard="email-address" />
      <Field label="Senha" value={password} onChange={setPassword} placeholder="••••••" secure />
      {mode === 'signup' && (
        <Field label="Repita a senha" value={password2} onChange={setPassword2} placeholder="••••••" secure />
      )}
      <Pressable style={s.btnDark} onPress={submit} disabled={props.busy}>
        <Text style={s.btnDarkText}>{props.busy ? 'Aguarde…' : mode === 'signup' ? 'cadastrar' : 'entrar'}</Text>
      </Pressable>
      {!supabaseConfigured && (
        <Text style={s.hint}>
          Modo local de teste: o Supabase ainda não foi configurado neste aparelho,
          então a conta fica salva só aqui. Veja o README para conectar.
        </Text>
      )}
    </Shell>
  );
}

// ---------------- dados iniciais / medidas ----------------
function InitialDataScreen(props: {
  name: string; busy: boolean;
  onSave: (sex: Sex, age: number | null, weightKg: number | null, heightCm: number | null) => void;
}) {
  const [sex, setSex] = useState<Sex>('homem');
  const [age, setAge] = useState('');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  return (
    <Shell title="Seus dados iniciais" avatar>
      <View style={s.segment}>
        {(['homem', 'mulher'] as Sex[]).map((v) => (
          <Pressable key={v} style={[s.segmentItem, sex === v && s.segmentItemActive]} onPress={() => setSex(v)}>
            <Text style={[s.segmentText, sex === v && s.segmentTextActive]}>{v === 'homem' ? 'Homem' : 'Mulher'}</Text>
          </Pressable>
        ))}
      </View>
      <Field label="Idade" value={age} onChange={setAge} placeholder="Ex.: 23" keyboard="numeric" />
      <Field label="Peso(kg)" value={weight} onChange={setWeight} placeholder="Ex.: 83" keyboard="numeric" />
      <Field label="Altura(cm)" value={height} onChange={setHeight} placeholder="Ex.: 180" keyboard="numeric" />
      <View style={s.stepFooter}>
        <Text style={s.stepLabel}>Etapa 1 de 2</Text>
        <Pressable
          style={s.btnStep}
          disabled={props.busy}
          onPress={() => props.onSave(sex, num(age), num(weight), num(height))}
        >
          <Text style={s.btnStepText}>{props.busy ? 'Salvando…' : 'Próximo'}</Text>
        </Pressable>
      </View>
    </Shell>
  );
}

// 8 campos oficiais (MEASUREMENT_FIELDS), nesta ordem
const MEASURE_FIELDS: { key: keyof Omit<Measurement, 'id' | 'date'>; label: string }[] = [
  { key: 'neck', label: 'Pescoço' }, { key: 'waist', label: 'Cintura' },
  { key: 'abdomen', label: 'Abdômen' }, { key: 'hip', label: 'Quadril' },
  { key: 'armRelaxed', label: 'Braço relaxado' }, { key: 'armFlexed', label: 'Braço contraído' },
  { key: 'thigh', label: 'Coxa' }, { key: 'calf', label: 'Panturrilha' },
];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const fmtDateShort = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
};

function MeasuresForm(props: {
  title: string; stepLabel?: string; busy: boolean;
  onSave: (m: Measurement) => void; onSkip?: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const save = () => {
    const m: Measurement = {
      id: uid(), date: todayISO(), neck: null, waist: null, abdomen: null, hip: null,
      armRelaxed: null, armFlexed: null, thigh: null, calf: null, chest: null,
    };
    for (const f of MEASURE_FIELDS) m[f.key] = num(values[f.key] ?? '');
    props.onSave(m);
  };
  const isOnboarding = !!props.stepLabel;
  return (
    <Shell
      title={props.title}
      avatar={isOnboarding}
      subtitle={props.onSkip && isOnboarding ? 'Pular por enquanto' : undefined}
      onSubtitlePress={props.onSkip}
    >
      <View style={s.measuresGrid}>
        {MEASURE_FIELDS.map((f) => (
          <View key={f.key} style={s.measureCell}>
            <Field
              label={`${f.label} (cm)`} keyboard="numeric" placeholder="—"
              value={values[f.key] ?? ''}
              onChange={(v) => setValues({ ...values, [f.key]: v })}
            />
          </View>
        ))}
      </View>
      {isOnboarding ? (
        <View style={s.stepFooter}>
          <Text style={s.stepLabel}>{props.stepLabel}</Text>
          <Pressable style={s.btnStep} onPress={save} disabled={props.busy}>
            <Text style={s.btnStepText}>{props.busy ? 'Salvando…' : 'Finalizar'}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Pressable style={s.btnDark} onPress={save} disabled={props.busy}>
            <Text style={s.btnDarkText}>{props.busy ? 'Salvando…' : 'Salvar medidas'}</Text>
          </Pressable>
          {props.onSkip && (
            <Pressable onPress={props.onSkip}>
              <Text style={s.link}>Voltar</Text>
            </Pressable>
          )}
        </>
      )}
    </Shell>
  );
}

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Peito: Dumbbell, Costas: Grab, Pernas: Footprints, Ombros: Triangle,
  'Braços': BicepsFlexed, 'Abdômen': CircleDot, 'Corpo todo': PersonStanding,
  Cardio: HeartPulse,
};
// contagens exibidas no oficial
const CATEGORY_COUNTS: Record<string, number> = {
  Peito: 7, Costas: 7, Pernas: 8, Ombros: 5, 'Braços': 7, 'Abdômen': 4,
  'Corpo todo': 5, Cardio: 5,
};

// ---------------- home ----------------
// iniciais do oficial: primeira + última letra do nome, maiúsculas
const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0].charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
};
const workoutTitle = (w: Workout) => w.title?.trim() || w.category;

function HomeScreen(props: {
  user: SessionUser; data: AppData; setData: (d: AppData) => void;
  run: (fn: () => Promise<void>) => Promise<void>; busy: boolean;
  go: (t: Tab) => void;
  openCategory: (category: string, workoutId: string | null) => void;
  onSignOut: () => void;
}) {
  const [search, setSearch] = useState('');
  const [showProfile, setShowProfile] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);
  const categories = CATEGORIES.filter((c) =>
    c.toLowerCase().includes(search.trim().toLowerCase()));
  const today = new Date();
  const name = props.data.profile.name || props.user.name;
  const monthShort = MONTHS[today.getMonth()].slice(0, 3).toLowerCase();
  const todayMeals = props.data.meals.filter((m) => m.date === todayISO());
  const totals = todayMeals.reduce(
    (a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, fat: a.fat + m.fat, carbs: a.carbs + m.carbs }),
    { kcal: 0, protein: 0, fat: 0, carbs: 0 },
  );
  const todayWorkouts = props.data.workouts.filter((w) => w.date === todayISO());
  const trainedToday = todayWorkouts.length > 0;
  const estimate = calorieEstimate(props.data, todayISO());
  const openCategory = (c: string) => {
    const done = props.data.workouts.find((w) => w.date === todayISO() && w.category === c);
    props.openCategory(c, done ? done.id : null);
  };
  return (
    <ScrollView style={s.root} contentContainerStyle={s.homeScroll}>
      <View style={s.homeHead}>
        <View style={s.rowGap}>
          <Pressable style={s.homeAvatar} onPress={() => setShowProfile(true)} accessibilityLabel="Abrir meu perfil">
            <Text style={s.homeAvatarLetter}>{initialsOf(name)}</Text>
          </Pressable>
          <View style={s.flex1}>
            <Text style={s.homeDate}>{today.getDate()} {monthShort} {today.getFullYear()}</Text>
            <Text style={s.homeName} numberOfLines={1}>{name}</Text>
            <View style={s.streakRow}>
              <Flame size={15} color="#f2a03d" />
              <Text style={s.homeStreak}>
                Dias de ofensiva: {String(streakDays(props.data)).padStart(2, '0')}
              </Text>
            </View>
          </View>
          <Pressable style={s.settingsBtn} onPress={() => setShowProfile(true)} accessibilityLabel="Configurações">
            <Settings size={24} color="#fff" strokeWidth={2} />
          </Pressable>
        </View>
        <View style={s.searchRow}>
          <Search size={20} color="#e8ebe8" strokeWidth={2.4} />
          <TextInput
            style={s.searchInput} value={search} onChangeText={setSearch}
            placeholder="pesquise aqui..." placeholderTextColor="rgba(255,255,255,0.6)"
          />
        </View>
        {search.trim() !== '' && (
          <Pop style={s.searchDropdown}>
            {categories.length === 0 && <Text style={s.empty}>Nenhuma categoria encontrada.</Text>}
            {categories.map((c) => {
              const Icon = CATEGORY_ICONS[c] ?? Dumbbell;
              return (
                <Pressable key={c} style={s.searchItem} onPress={() => openCategory(c)}>
                  <View style={s.catIconBox}><Icon size={21} color="#fff" strokeWidth={2.3} /></View>
                  <Text style={s.catName}>{c}</Text>
                </Pressable>
              );
            })}
          </Pop>
        )}
      </View>
      {/* .header-curve oficial: border-radius 50% 40px — elipse SVG */}
      <Svg width={Dimensions.get('window').width} height={40} style={s.headerCurve}>
        <Ellipse cx={Dimensions.get('window').width / 2} cy={0} rx={Dimensions.get('window').width / 2} ry={40} fill={INK} />
      </Svg>
      <View style={s.homeBody}>
        <View style={s.todayCard}>
          <Text style={s.todayLabel}>Gasto até o momento</Text>
          <Text style={s.todayKcal}>
            {estimate ? fmt(burnSoFar(estimate, now)) : '—'} <Text style={s.todayKcalUnit}>kcal</Text>
          </Text>
          {!estimate && (
            <Text style={s.todayCompleteHint}>
              Complete peso, idade e altura nas Configurações.
            </Text>
          )}
          <Text style={s.todayMacrosLabel}>Macros consumidos hoje</Text>
          <MacroBars protein={totals.protein} fat={totals.fat} carbs={totals.carbs} />
          <View style={{ height: 20 }} />
          <View style={s.rowGap}>
            {trainedToday ? (
              <Pressable style={[s.todayBtnDone, s.flex1]} onPress={() => props.go('treinos')}>
                <Lock size={16} color="rgba(255,255,255,0.7)" strokeWidth={2.4} />
                <Text style={s.todayBtnDoneText}>Feito hoje</Text>
              </Pressable>
            ) : (
              <Pressable style={[s.todayBtnWhite, s.flex1]} onPress={() => props.go('treinos')}>
                <Text style={s.todayBtnWhiteText}>Registrar treino</Text>
              </Pressable>
            )}
            <Pressable style={[s.todayBtnDark, s.flex1]} onPress={() => props.go('refeicoes')}>
              <Text style={s.todayBtnDarkText}>Adicionar refeição</Text>
            </Pressable>
          </View>
        </View>
        {(() => {
          const lastWeight = [...props.data.weights].sort((a, b) => b.date.localeCompare(a.date))[0];
          const lastMeasure = [...props.data.measurements].sort((a, b) => b.date.localeCompare(a.date))[0];
          const daysSince = (iso?: string) => iso
            ? Math.floor((Date.now() - new Date(iso + 'T12:00:00').getTime()) / 86400000) : 999;
          return (
            <>
              {daysSince(lastWeight?.date) >= 7 && (
                <Pressable style={[s.notice, { backgroundColor: '#fdf3e3' }]} onPress={() => props.go('evolucao')}>
                  <View style={[s.noticeIcon, { backgroundColor: '#f2a03d' }]}>
                    <Scale size={22} color="#fff" strokeWidth={2.3} />
                  </View>
                  <View style={s.flex1}>
                    <Text style={s.noticeTitle}>Hora de se pesar</Text>
                    <Text style={s.noticeText}>Registre seu peso da semana para acompanhar a evolução.</Text>
                  </View>
                  <ChevronRight size={20} color={GRAY} strokeWidth={2.4} />
                </Pressable>
              )}
              {daysSince(lastMeasure?.date) >= 30 && (
                <Pressable style={[s.notice, { backgroundColor: '#eef5e9' }]} onPress={() => props.go('evolucao')}>
                  <View style={[s.noticeIcon, { backgroundColor: '#7fb069' }]}>
                    <Ruler size={22} color="#fff" strokeWidth={2.3} />
                  </View>
                  <View style={s.flex1}>
                    <Text style={s.noticeTitle}>Hora das medidas</Text>
                    <Text style={s.noticeText}>Registre suas medidas do mês em cm.</Text>
                  </View>
                  <ChevronRight size={20} color={GRAY} strokeWidth={2.4} />
                </Pressable>
              )}
            </>
          );
        })()}
        <Text style={s.section}>Categorias de treino</Text>
        <View style={s.grid}>
          {categories.map((c) => {
            const Icon = CATEGORY_ICONS[c] ?? Dumbbell;
            const workouts = props.data.workouts.filter((w) => w.category === c);
            const last = [...workouts].sort((a, b) => b.date.localeCompare(a.date))[0];
            const doneToday = workoutGroupDoneOn(props.data, todayISO(), c);
            const lastLabel = doneToday
              ? 'Bloqueado até amanhã'
              : last
                ? `Último: ${last.date.split('-')[2]}/${last.date.split('-')[1]}`
                : 'Ainda não treinou';
            return (
              <Pressable key={c} style={s.catCard} onPress={() => openCategory(c)}>
                {doneToday && (
                  <View style={s.doneBadge}>
                    <Lock size={11} color="#fff" strokeWidth={2.6} />
                    <Text style={s.doneBadgeText}>Feito hoje</Text>
                  </View>
                )}
                <View style={s.catIconBox}><Icon size={21} color="#fff" strokeWidth={2.3} /></View>
                <Text style={s.catName}>{c}</Text>
                <Text style={s.catCount}>
                  {c === 'Cardio'
                    ? 'Registrado em minutos'
                    : `${CATEGORY_COUNTS[c] ?? EXERCISE_SUGGESTIONS[c]?.length ?? 0} exercícios`}
                </Text>
                <Text style={s.catCount}>{lastLabel}</Text>
              </Pressable>
            );
          })}
        </View>
        {props.data.workouts.length > 0 && (
          <>
            <Text style={s.section}>Últimos treinos</Text>
            {[...props.data.workouts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map((w) => {
              const Icon = CATEGORY_ICONS[w.category] ?? Dumbbell;
              return (
                <Pressable key={w.id} style={s.historyCard} onPress={() => props.go('treinos')}>
                  <View style={s.rowBetween}>
                    <View style={[s.rowGap, { alignItems: 'center' }]}>
                      <View style={s.catIconBox}><Icon size={21} color="#fff" strokeWidth={2.3} /></View>
                      <View>
                        <Text style={s.historyTitle}>{workoutTitle(w)}</Text>
                        <Text style={s.historyLine}>
                          {w.category} · {fmtDateShort(w.date)} · {w.exercises.length} {w.category === 'Cardio' ? (w.exercises.length === 1 ? 'atividade' : 'atividades') : (w.exercises.length === 1 ? 'exercício' : 'exercícios')}
                        </Text>
                      </View>
                    </View>
                    <ChevronRight size={22} color={INK} strokeWidth={2.6} />
                  </View>
                </Pressable>
              );
            })}
          </>
        )}
      </View>
      <ProfileSheet
        visible={showProfile} onClose={() => setShowProfile(false)}
        user={props.user} data={props.data} setData={props.setData}
        run={props.run} busy={props.busy} onSignOut={props.onSignOut}
      />
    </ScrollView>
  );
}

// Folha "Configurações" do oficial: perfil editável + sair da conta.
function ProfileSheet(props: {
  visible: boolean; onClose: () => void; user: SessionUser; data: AppData;
  setData: (d: AppData) => void;
  run: (fn: () => Promise<void>) => Promise<void>; busy: boolean;
  onSignOut: () => void;
}) {
  const profile = props.data.profile;
  const [name, setName] = useState(profile.name);
  const [sex, setSex] = useState<Sex | null>(profile.sex);
  const [age, setAge] = useState(profile.age != null ? String(profile.age) : '');
  const [height, setHeight] = useState(profile.heightCm != null ? String(profile.heightCm).replace('.', ',') : '');
  const [goal, setGoal] = useState<Goal>(profile.goal ?? 'manter');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (props.visible) {
      setName(profile.name);
      setSex(profile.sex);
      setAge(profile.age != null ? String(profile.age) : '');
      setHeight(profile.heightCm != null ? String(profile.heightCm).replace('.', ',') : '');
      setGoal(profile.goal ?? 'manter');
      setError('');
      setSaved(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.visible]);

  const save = () =>
    props.run(async () => {
      setSaved(false);
      if (!name.trim()) { setError('Informe seu nome.'); return; }
      const ageNum = age.trim() ? Math.round(num(age) ?? NaN) : null;
      if (age.trim() && (!Number.isFinite(ageNum) || (ageNum as number) < 10 || (ageNum as number) > 100)) {
        setError('Confira sua idade (entre 10 e 100 anos).');
        return;
      }
      const heightNum = height.trim() ? num(height) : null;
      if (height.trim() && (!heightNum || heightNum < 80 || heightNum > 260)) {
        setError('Confira sua altura em cm, por exemplo 180.');
        return;
      }
      setError('');
      const next: AppData = {
        ...props.data,
        profile: { ...profile, name: name.trim(), sex, age: ageNum, heightCm: heightNum, goal },
      };
      props.setData(next);
      await persistProfile(props.user, next);
      setSaved(true);
    });

  const displayName = profile.name || props.user.name;
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      <Text style={s.sheetTitle}>Configurações</Text>
      <View style={[s.rowGap, { alignItems: 'center', marginBottom: 20 }]}>
        <View style={s.profileAvatar}>
          <Text style={s.profileLetter}>{initialsOf(displayName)}</Text>
        </View>
        <View style={s.flex1}>
          <Text style={s.settingsName} numberOfLines={1}>{displayName}</Text>
          <Text style={s.settingsEmail} numberOfLines={1}>{props.user.email}</Text>
        </View>
      </View>
      <Text style={s.label}>Nome</Text>
      <View style={s.softField}>
        <TextInput style={[s.input, s.flex1]} value={name} onChangeText={setName} placeholderTextColor={GRAY} />
      </View>
      <View style={[s.segment, { marginTop: 20, marginBottom: 20 }]}>
        {(['homem', 'mulher'] as Sex[]).map((v) => (
          <Pressable
            key={v}
            style={[s.settingsSegmentItem, sex === v && s.settingsSegmentItemActive]}
            onPress={() => setSex(v)}
          >
            <Text style={[s.segmentText, sex === v && { color: '#fff' }]}>
              {v === 'homem' ? 'Homem' : 'Mulher'}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={s.rowGap}>
        <View style={s.flex1}>
          <Text style={s.label}>Idade</Text>
          <View style={s.softField}>
            <TextInput style={[s.input, s.flex1]} value={age} onChangeText={setAge} keyboardType="numeric" placeholderTextColor={GRAY} />
          </View>
        </View>
        <View style={s.flex1}>
          <Text style={s.label}>Altura (cm)</Text>
          <View style={s.softField}>
            <TextInput style={[s.input, s.flex1]} value={height} onChangeText={setHeight} keyboardType="numeric" placeholderTextColor={GRAY} />
          </View>
        </View>
      </View>
      <View style={{ marginTop: 20 }}>
        <Text style={s.label}>Objetivo</Text>
        <View style={s.goalRow}>
          {GOALS.map((g) => (
            <Pressable
              key={g.key}
              style={[s.goalItem, goal === g.key && s.goalItemActive]}
              onPress={() => setGoal(g.key)}
              accessibilityState={{ selected: goal === g.key }}
            >
              <Text style={[s.goalText, goal === g.key && { color: '#fff' }]}>{g.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={s.goalHint}>
          Define sua meta de kcal na aba Refeições, a partir do seu gasto diário estimado.
        </Text>
      </View>
      {!!error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}
      {saved && <View style={s.successBox}><Text style={s.successText}>Perfil atualizado.</Text></View>}
      <Pressable style={s.btnDark} onPress={save} disabled={props.busy}>
        <Text style={s.btnDarkText}>{props.busy ? 'Salvando…' : 'Salvar perfil'}</Text>
      </Pressable>
      <Pressable style={s.logoutRow} onPress={() => { props.onClose(); props.onSignOut(); }}>
        <LogOut size={18} color="#dc2626" strokeWidth={2.4} />
        <Text style={s.logoutText}>Sair da conta</Text>
      </Pressable>
      <Text style={[s.hint, { textAlign: 'left' }]}>
        O VanFit é um acompanhamento para te ajudar a evoluir. Ele não substitui um nutricionista ou personal trainer.
      </Text>
    </Sheet>
  );
}

// ---------------- treinos ----------------
interface DraftSet { id: string; load: string; reps: string }
interface DraftExercise {
  id: string; name: string; sets: DraftSet[]; minutes: string;
}
interface EditorState {
  mode: 'new' | 'repeat' | 'edit';
  editingId: string | null;
  sourceTitle: string;
  sourceDate: string;
}

const draftFromWorkout = (w: Workout, keepIds: boolean): DraftExercise[] =>
  w.exercises.map((e) => ({
    id: keepIds ? e.id : uid(),
    name: e.name,
    minutes: e.durationMinutes != null ? String(e.durationMinutes) : '',
    sets: e.sets.length
      ? e.sets.map((x) => ({
          id: keepIds ? x.id : uid(),
          load: String(x.loadKg).replace('.', ','),
          reps: String(x.reps),
        }))
      : [{ id: uid(), load: '', reps: '' }],
  }));

const blankExercise = (): DraftExercise => ({
  id: uid(), name: '', minutes: '', sets: [{ id: uid(), load: '', reps: '' }],
});

function WorkoutsScreen(props: {
  user: SessionUser; data: AppData; setData: (d: AppData) => void;
  run: (fn: () => Promise<void>) => Promise<void>; busy: boolean;
  request: { category: string; workoutId: string | null } | null;
  clearRequest: () => void;
}) {
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [date, setDate] = useState(todayISO());
  const [dateText, setDateText] = useState(fmtDate(todayISO()));
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<DraftExercise[]>([blankExercise()]);
  const [error, setError] = useState('');
  const [showCategories, setShowCategories] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const history = useMemo(
    () => [...props.data.workouts].sort((a, b) => b.date.localeCompare(a.date)),
    [props.data.workouts],
  );
  const todayCategories = CATEGORIES.filter((c) =>
    workoutGroupDoneOn(props.data, todayISO(), c));
  const blockedCategories = CATEGORIES.filter((c) =>
    props.data.workouts.some(
      (w) => w.date === date && w.category === c && w.id !== editor?.editingId));

  const openNew = useCallback((presetCategory?: string) => {
    setEditor({ mode: 'new', editingId: null, sourceTitle: '', sourceDate: '' });
    setDate(todayISO());
    setDateText(fmtDate(todayISO()));
    setCategory(presetCategory ?? CATEGORIES[0]);
    setTitle('');
    setNotes('');
    setExercises([blankExercise()]);
    setError('');
    setShowCategories(false);
  }, []);

  const openRepeat = useCallback((w: Workout) => {
    setEditor({
      mode: 'repeat', editingId: null,
      sourceTitle: workoutTitle(w), sourceDate: w.date,
    });
    setDate(todayISO());
    setDateText(fmtDate(todayISO()));
    setCategory(w.category);
    setTitle(workoutTitle(w));
    setNotes(w.notes ?? '');
    setExercises(draftFromWorkout(w, false));
    setError('');
    setShowCategories(false);
  }, []);

  const openEdit = useCallback((w: Workout) => {
    setEditor({
      mode: 'edit', editingId: w.id,
      sourceTitle: workoutTitle(w), sourceDate: w.date,
    });
    setDate(w.date);
    setDateText(fmtDate(w.date));
    setCategory(w.category);
    setTitle(workoutTitle(w));
    setNotes(w.notes ?? '');
    setExercises(draftFromWorkout(w, true));
    setError('');
    setShowCategories(false);
  }, []);

  useEffect(() => {
    if (!props.request) return;
    const { category: reqCategory, workoutId } = props.request;
    props.clearRequest();
    const existing = workoutId
      ? props.data.workouts.find((w) => w.id === workoutId)
      : undefined;
    if (existing) openEdit(existing);
    else openNew(reqCategory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.request]);

  const changeDateText = (v: string) => {
    setDateText(v);
    const [d, mo, y] = v.split('/').map(Number);
    if (y && mo && d && v.length >= 8) {
      setDate(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
  };

  const isCardio = category === 'Cardio';

  const saveWorkout = () =>
    props.run(async () => {
      setError('');
      if (!title.trim()) {
        setError('Dê um nome ao treino, por exemplo “Peito e tríceps”.');
        return;
      }
      if (blockedCategories.includes(category)) {
        setError(
          `Você já registrou ${category} nesse dia e o registro está bloqueado. ` +
          'Edite o treino já salvo ou escolha outro grupo — esse grupo desbloqueia no dia seguinte.',
        );
        return;
      }
      if (exercises.some((e) => !e.name.trim())) {
        setError(isCardio
          ? 'Informe o aparelho ou a atividade de cardio, por exemplo “Esteira”.'
          : 'Informe o nome de todos os exercícios.');
        return;
      }
      if (!isCardio) {
        const cardioName = exercises.find((e) => isCardioExerciseName(e.name));
        if (cardioName) {
          setError(
            `“${cardioName.name.trim()}” é cardio e não entra na lista de exercícios com carga e repetições. ` +
            'Troque a categoria para Cardio e informe só os minutos.',
          );
          return;
        }
      }
      const built: Workout['exercises'] = [];
      for (const e of exercises) {
        if (isCardio) {
          const minutes = Math.round(num(e.minutes) ?? NaN);
          if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
            setError(`Informe quantos minutos de “${e.name.trim()}”, por exemplo 30.`);
            return;
          }
          built.push({ id: e.id, name: e.name.trim(), sets: [], durationMinutes: minutes });
        } else {
          const sets: Workout['exercises'][number]['sets'] = [];
          for (const x of e.sets) {
            const load = num(x.load);
            const reps = Math.round(num(x.reps) ?? NaN);
            if (load == null || load < 0 || load > 1000) {
              setError(`Confira a carga de “${e.name.trim()}” em kg (0 para peso do corpo).`);
              return;
            }
            if (!Number.isFinite(reps) || reps < 1 || reps > 500) {
              setError(`Confira as repetições de “${e.name.trim()}”.`);
              return;
            }
            sets.push({ id: x.id, loadKg: load, reps });
          }
          built.push({ id: e.id, name: e.name.trim(), sets, durationMinutes: null });
        }
      }
      const workout: Workout = {
        id: editor?.editingId ?? uid(),
        date, category, title: title.trim(), notes: notes.trim(),
        exercises: built,
      };
      const next: AppData = {
        ...props.data,
        workouts: editor?.editingId
          ? props.data.workouts.map((w) => (w.id === workout.id ? workout : w))
          : [...props.data.workouts, workout],
      };
      props.setData(next);
      await persistWorkout(props.user, next, workout);
      setEditor(null);
    });

  const removeWorkout = (id: string) =>
    props.run(async () => {
      const next = { ...props.data, workouts: props.data.workouts.filter((w) => w.id !== id) };
      props.setData(next);
      await deleteRow(props.user, next, 'workouts', id);
      setConfirmDelete(null);
      setExpanded(null);
    });

  const workoutSub = (w: Workout) => {
    const n = w.exercises.length;
    const detail = w.category === 'Cardio'
      ? `${fmt(w.exercises.reduce((a, e) => a + (e.durationMinutes ?? 0), 0))} min`
      : `${w.exercises.reduce((a, e) => a + e.sets.length, 0)} séries`;
    return `${w.category} · ${fmtDateShort(w.date)} · ${n} ${w.category === 'Cardio' ? (n === 1 ? 'atividade' : 'atividades') : (n === 1 ? 'exercício' : 'exercícios')} · ${detail}` +
      (w.date === todayISO() ? ' · hoje, bloqueado' : '');
  };

  const repeatButton = (w: Workout, dark: boolean) => {
    const done = workoutGroupDoneOn(props.data, todayISO(), w.category);
    return (
      <Pressable
        style={[
          dark ? s.repeatBtnDark : s.repeatBtnLight,
          done && (dark ? s.repeatBtnDoneDark : s.repeatBtnDoneLight),
        ]}
        disabled={done}
        onPress={() => openRepeat(w)}
      >
        {done
          ? <Lock size={15} color={dark ? 'rgba(255,255,255,0.5)' : GRAY} strokeWidth={2.4} />
          : <Repeat2 size={16} color={INK} strokeWidth={2.4} />}
        <Text style={[
          dark ? s.repeatBtnTextDark : s.repeatBtnTextLight,
          done && { color: dark ? 'rgba(255,255,255,0.5)' : GRAY },
        ]}>
          {done ? 'Feito hoje' : 'Repetir'}
        </Text>
      </Pressable>
    );
  };

  const editorTitle = editor?.mode === 'repeat'
    ? 'Repetir treino'
    : editor?.mode === 'edit' ? 'Editar treino' : 'Registrar treino';

  return (
    <View style={s.flex1}>
      <View style={[s.pageHead, s.rowBetween]}>
        <Text style={s.pageTitle}>Treinos</Text>
        <Pressable style={s.newWorkoutBtn} onPress={() => openNew()}>
          <Plus size={19} color="#fff" strokeWidth={2.6} />
          <Text style={s.newWorkoutBtnText}>Novo treino</Text>
        </Pressable>
      </View>
      <View style={s.pageBody}>
        <ScrollView contentContainerStyle={s.pageScroll} keyboardShouldPersistTaps="handled">
          {todayCategories.length > 0 && (
            <View style={s.lockBanner}>
              <Lock size={15} color={GRAY} strokeWidth={2.4} />
              <Text style={s.lockBannerText}>
                Hoje já registrado: {todayCategories.join(', ')}. Esse registro fica bloqueado e desbloqueia amanhã — para corrigir, edite o treino. Outro grupo você ainda pode registrar hoje.
              </Text>
            </View>
          )}

          {history.length > 0 && (
            <>
              <View style={[s.sectionIconRow, { marginTop: 28 }]}>
                <Repeat2 size={22} color={INK} strokeWidth={2.4} />
                <Text style={s.sectionDarkInline}>Repetir treino</Text>
              </View>
              <Text style={s.repeatSub}>
                Use um registro já feito, com as mesmas máquinas, e ajuste as cargas e repetições antes de salvar como treino de hoje.
              </Text>
              {history.slice(0, 4).map((w) => (
                <View key={w.id} style={s.repeatCard}>
                  <View style={s.flex1}>
                    <Text style={s.repeatCardTitle} numberOfLines={1}>{workoutTitle(w)}</Text>
                    <Text style={s.repeatCardSub}>
                      {w.category} · {fmtDateShort(w.date)} · {w.exercises.length} {w.category === 'Cardio' ? (w.exercises.length === 1 ? 'atividade' : 'atividades') : (w.exercises.length === 1 ? 'exercício' : 'exercícios')}
                    </Text>
                  </View>
                  {repeatButton(w, true)}
                </View>
              ))}
            </>
          )}

          <Text style={s.sectionDark}>Histórico</Text>
          {history.length === 0 && (
            <Text style={s.empty}>
              Nenhum treino registrado ainda. Toque em “Novo treino” e anote os exercícios, as cargas e as repetições.
            </Text>
          )}
          {history.map((w) => (
            <View key={w.id} style={s.historyCard}>
              <Pressable
                style={s.rowBetween}
                onPress={() => setExpanded(expanded === w.id ? null : w.id)}
              >
                <View style={[s.flex1, { marginRight: 8 }]}>
                  <Text style={s.historyTitle}>{workoutTitle(w)}</Text>
                  <Text style={s.historyLine}>{workoutSub(w)}</Text>
                </View>
                <View style={{ transform: [{ rotate: expanded === w.id ? '90deg' : '0deg' }] }}>
                  <ChevronRight size={20} color={GRAY} strokeWidth={2.4} />
                </View>
              </Pressable>
              {expanded === w.id && (
                <Rise>
                  {w.exercises.map((e) => (
                    <View key={e.id} style={s.historyExercise}>
                      <Text style={s.historyExerciseName}>{e.name}</Text>
                      <Text style={s.historyLine}>
                        {e.durationMinutes != null
                          ? `${fmt(e.durationMinutes)} min`
                          : e.sets.map((x) => `${fmt(x.loadKg, Number.isInteger(x.loadKg) ? 0 : 1)} kg × ${x.reps}`).join('  ·  ')}
                      </Text>
                    </View>
                  ))}
                  {!!w.notes?.trim() && <Text style={[s.historyLine, { marginTop: 8 }]}>{w.notes}</Text>}
                  {confirmDelete === w.id ? (
                    <View style={[s.rowGap, { marginTop: 12, alignItems: 'center' }]}>
                      <Text style={s.deleteConfirmText}>Apagar este treino?</Text>
                      <Pressable style={s.deleteConfirmBtn} onPress={() => removeWorkout(w.id)}>
                        <Text style={s.deleteConfirmBtnText}>Apagar</Text>
                      </Pressable>
                      <Pressable style={s.deleteCancelBtn} onPress={() => setConfirmDelete(null)}>
                        <Text style={s.deleteCancelBtnText}>Cancelar</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={[s.rowGap, { marginTop: 12 }]}>
                      <Pressable style={[s.editWorkoutBtn, s.flex1]} onPress={() => openEdit(w)}>
                        <Pencil size={16} color="#fff" strokeWidth={2.4} />
                        <Text style={s.editWorkoutBtnText}>Editar</Text>
                      </Pressable>
                      {repeatButton(w, false)}
                      <Pressable
                        style={s.trashBtn}
                        onPress={() => setConfirmDelete(w.id)}
                        accessibilityLabel="Apagar treino"
                      >
                        <Trash2 size={18} color="#dc2626" strokeWidth={2.2} />
                      </Pressable>
                    </View>
                  )}
                </Rise>
              )}
            </View>
          ))}
        </ScrollView>
      </View>

      <Sheet visible={!!editor} onClose={() => setEditor(null)}>
        <Text style={s.sheetTitle}>{editorTitle}</Text>
        {editor?.mode === 'repeat' && (
          <View style={s.copyNotice}>
            <Repeat2 size={17} color="#3f6212" strokeWidth={2.4} />
            <Text style={s.copyNoticeText}>
              Cópia de “{editor.sourceTitle}” de {fmtDateShort(editor.sourceDate)}, com {isCardio ? 'as mesmas atividades. Ajuste os minutos' : 'as mesmas máquinas. Ajuste as cargas e repetições'} se quiser — ao salvar, vira o treino de {date === todayISO() ? 'hoje' : fmtDateShort(date)}.
            </Text>
          </View>
        )}
        <View style={s.rowGap}>
          <View style={s.flex1}>
            <Text style={s.label}>Data</Text>
            <View style={s.softField}>
              <TextInput
                style={[s.input, s.flex1, { fontSize: 16 }]}
                value={dateText} onChangeText={changeDateText}
                keyboardType="numeric" placeholder="dd/mm/aaaa" placeholderTextColor={GRAY}
              />
              <Calendar size={18} color={INK} strokeWidth={2} />
            </View>
          </View>
          <View style={s.flex1}>
            <Text style={s.label}>Categoria</Text>
            <Pressable style={s.softField} onPress={() => setShowCategories(!showCategories)}>
              <Text style={[s.input, s.flex1, { fontSize: 16 }]}>{category}</Text>
              <ChevronDown size={18} color={INK} strokeWidth={2.4} />
            </Pressable>
          </View>
        </View>
        {showCategories && (
          <View style={s.categoryList}>
            {CATEGORIES.map((c) => {
              const blocked = blockedCategories.includes(c);
              return (
                <Pressable
                  key={c}
                  style={[s.categoryOption, category === c && s.categoryOptionActive]}
                  disabled={blocked}
                  onPress={() => { setCategory(c); setShowCategories(false); }}
                >
                  <Text style={[s.categoryOptionText, blocked && { color: GRAY }]}>
                    {c}{blocked ? ' (já registrado)' : ''}
                  </Text>
                  {blocked && <Lock size={14} color={GRAY} strokeWidth={2.4} />}
                </Pressable>
              );
            })}
          </View>
        )}
        {blockedCategories.length > 0 && (
          <View style={[s.lockBanner, { marginTop: 12 }]}>
            <Lock size={14} color={GRAY} strokeWidth={2.4} />
            <Text style={s.lockBannerText}>
              Já registrado nesse dia: {blockedCategories.join(', ')} — bloqueado para um novo registro{date === todayISO() ? ', desbloqueia amanhã' : ''}. Para corrigir, edite o treino salvo.
            </Text>
          </View>
        )}
        <View style={{ marginTop: 20 }}>
          <Text style={s.label}>Nome do treino</Text>
          <View style={s.softField}>
            <TextInput
              style={[s.input, s.flex1]} value={title} onChangeText={setTitle}
              placeholder="Peito e tríceps" placeholderTextColor={GRAY}
            />
          </View>
        </View>
        {isCardio && (
          <View style={[s.lockBanner, { marginTop: 16 }]}>
            <Text style={s.lockBannerText}>
              Cardio é só em minutos: informe quanto tempo você fez em cada aparelho, sem série e sem carga.
            </Text>
          </View>
        )}
        {exercises.map((e, ei) => (
          <View key={e.id} style={s.exerciseBox}>
            <View style={[s.rowGap, { alignItems: 'center' }]}>
              <View style={[s.whiteField, s.flex1]}>
                <TextInput
                  style={[s.exerciseNameInput, s.flex1]} value={e.name}
                  onChangeText={(v) => setExercises(exercises.map((x, j) => (j === ei ? { ...x, name: v } : x)))}
                  placeholder={isCardio ? 'Aparelho ou atividade' : 'Nome do exercício'} placeholderTextColor={GRAY}
                />
              </View>
              {exercises.length > 1 && (
                <Pressable
                  style={s.circleTrash}
                  onPress={() => setExercises(exercises.filter((_, j) => j !== ei))}
                  accessibilityLabel="Remover exercício"
                >
                  <Trash2 size={18} color="#dc2626" strokeWidth={2.2} />
                </Pressable>
              )}
            </View>
            {isCardio ? (
              <View style={[s.rowGap, { alignItems: 'center', marginTop: 12 }]}>
                <Text style={s.minutesLabel}>Minutos</Text>
                <View style={[s.whiteField, s.flex1]}>
                  <TextInput
                    style={[s.minutesInput, s.flex1]} value={e.minutes}
                    onChangeText={(v) => setExercises(exercises.map((x, j) => (j === ei ? { ...x, minutes: v } : x)))}
                    keyboardType="numeric" placeholder="30" placeholderTextColor={GRAY}
                  />
                  <Text style={s.suffix}>min</Text>
                </View>
              </View>
            ) : (
              <>
                <View style={s.setHeader}>
                  <Text style={[s.setHeaderText, { width: 52, textAlign: 'center' }]}>Série</Text>
                  <Text style={[s.setHeaderText, s.flex1, { textAlign: 'center' }]}>Carga (kg)</Text>
                  <Text style={[s.setHeaderText, s.flex1, { textAlign: 'center' }]}>Repetições</Text>
                  <View style={{ width: 40 }} />
                </View>
                {e.sets.map((x, si) => (
                  <View key={x.id} style={[s.rowGap, { alignItems: 'center', marginTop: 8 }]}>
                    <Text style={s.setNumber}>{si + 1}</Text>
                    <View style={[s.whiteFieldSmall, s.flex1]}>
                      <TextInput
                        style={[s.setInput, s.flex1]} value={x.load}
                        onChangeText={(v) => setExercises(exercises.map((ex, j) => j === ei
                          ? { ...ex, sets: ex.sets.map((y, k) => (k === si ? { ...y, load: v } : y)) } : ex))}
                        keyboardType="numeric" placeholder="40" placeholderTextColor={GRAY}
                      />
                    </View>
                    <View style={[s.whiteFieldSmall, s.flex1]}>
                      <TextInput
                        style={[s.setInput, s.flex1]} value={x.reps}
                        onChangeText={(v) => setExercises(exercises.map((ex, j) => j === ei
                          ? { ...ex, sets: ex.sets.map((y, k) => (k === si ? { ...y, reps: v } : y)) } : ex))}
                        keyboardType="numeric" placeholder="10" placeholderTextColor={GRAY}
                      />
                    </View>
                    {e.sets.length > 1 ? (
                      <Pressable
                        style={s.circleX}
                        onPress={() => setExercises(exercises.map((ex, j) => j === ei
                          ? { ...ex, sets: ex.sets.filter((_, k) => k !== si) } : ex))}
                        accessibilityLabel="Remover série"
                      >
                        <X size={16} color="#dc2626" strokeWidth={2.4} />
                      </Pressable>
                    ) : <View style={{ width: 40 }} />}
                  </View>
                ))}
                <Pressable
                  style={s.addSetBtn}
                  onPress={() => setExercises(exercises.map((ex, j) => {
                    if (j !== ei) return ex;
                    const last = ex.sets[ex.sets.length - 1];
                    return { ...ex, sets: [...ex.sets, { id: uid(), load: last?.load ?? '', reps: last?.reps ?? '' }] };
                  }))}
                >
                  <Plus size={18} color={INK} strokeWidth={2.6} />
                  <Text style={s.addSetText}>Adicionar série</Text>
                </Pressable>
              </>
            )}
          </View>
        ))}
        <Pressable style={s.btnOutline} onPress={() => setExercises([...exercises, blankExercise()])}>
          <Plus size={19} color={INK} strokeWidth={2.6} />
          <Text style={s.btnOutlineText}>
            {isCardio ? 'Adicionar aparelho ou atividade' : 'Adicionar exercício'}
          </Text>
        </Pressable>
        <View style={{ marginTop: 20 }}>
          <Text style={s.label}>Observações (opcional)</Text>
          <View style={[s.softField, { alignItems: 'flex-start', minHeight: 72 }]}>
            <TextInput
              style={[s.input, s.flex1, { fontSize: 16 }]} value={notes} onChangeText={setNotes}
              placeholder="Como foi o treino?" placeholderTextColor={GRAY} multiline
            />
          </View>
        </View>
        {!!error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}
        <Pressable style={s.btnDark} onPress={saveWorkout} disabled={props.busy}>
          <Text style={s.btnDarkText}>
            {props.busy ? 'Salvando…' : editor?.mode === 'repeat' ? 'Salvar treino repetido' : 'Salvar treino'}
          </Text>
        </Pressable>
      </Sheet>
    </View>
  );
}

// ---------------- refeições ----------------
function MacroBars(props: { protein: number; fat: number; carbs: number; light?: boolean }) {
  const total = Math.max(1, props.protein + props.fat + props.carbs);
  const col = (label: string, value: number, color: string) => (
    <View style={s.macroCol}>
      <View style={[s.macroTrackV, props.light && { backgroundColor: '#d9dbd5' }]}>
        <View
          style={[
            s.macroFillV,
            { backgroundColor: color, height: `${Math.max(8, Math.min(100, (value / total) * 100))}%` },
          ]}
        />
      </View>
      <View>
        <Text style={[s.macroValue, props.light && { color: INK }]}>{fmt(value, 1)}g</Text>
        <Text style={[s.macroLabel, props.light && { color: GRAY }]}>{label}</Text>
      </View>
    </View>
  );
  return (
    <View style={s.macroRowV}>
      {col('Proteína', props.protein, '#7fb069')}
      {col('Gorduras', props.fat, '#e4572e')}
      {col('Carboidrato', props.carbs, '#f2a03d')}
    </View>
  );
}

function MealsScreen(props: {
  user: SessionUser; data: AppData; setData: (d: AppData) => void;
  run: (fn: () => Promise<void>) => Promise<void>; busy: boolean;
}) {
  const [date, setDate] = useState(todayISO());
  const [meal, setMeal] = useState<MealType>('cafe');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Food | null>(null);
  const [grams, setGrams] = useState('100');
  const [showCustom, setShowCustom] = useState(false);
  const [custom, setCustom] = useState({ name: '', kcal: '', protein: '', fat: '', carbs: '' });
  const stripAnim = useRef(new Animated.Value(1)).current;
  const contentAnim = useRef(new Animated.Value(1)).current;
  const [showAdd, setShowAdd] = useState(false);
  const [addedNames, setAddedNames] = useState<string[]>([]);
  const [locking, setLocking] = useState(false);

  const changeDate = (next: string, direction: 1 | -1) => {
    setDate(next);
    if (reduceMotion) return;
    const easing = Easing.bezier(0.22, 1, 0.36, 1);
    stripAnim.setValue(0);
    contentAnim.setValue(0);
    Animated.timing(stripAnim, { toValue: 1, duration: 300, easing, useNativeDriver: true }).start();
    Animated.timing(contentAnim, { toValue: 1, duration: 340, easing, useNativeDriver: true }).start();
    slideDir.current = direction;
  };
  const slideDir = useRef<1 | -1>(1);

  const foods = useMemo(() => {
    const all = [...props.data.customFoods, ...FOOD_CATALOG];
    const q = search.trim().toLowerCase();
    return (q ? all.filter((f) => f.name.toLowerCase().includes(q)) : all).slice(0, 12);
  }, [search, props.data.customFoods]);

  const entries = props.data.meals.filter((m) => m.date === date && m.meal === meal);
  const dayEntries = props.data.meals.filter((m) => m.date === date);
  const totals = dayEntries.reduce(
    (a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, fat: a.fat + m.fat, carbs: a.carbs + m.carbs }),
    { kcal: 0, protein: 0, fat: 0, carbs: 0 },
  );
  const g = num(grams) ?? 0;
  const preview = selected
    ? {
        kcal: (selected.kcal * g) / 100, protein: (selected.protein * g) / 100,
        fat: (selected.fat * g) / 100, carbs: (selected.carbs * g) / 100,
      }
    : null;

  const estimate = calorieEstimate(props.data, date);
  const locked = isMealLocked(props.data, date, meal);
  const mealLabel = MEALS.find((m) => m.key === meal)?.label ?? '';
  const mealLabelLower = mealLabel.charAt(0).toLowerCase() + mealLabel.slice(1);
  const isToday = date === todayISO();

  const addEntry = () =>
    props.run(async () => {
      if (locked) throw new Error('Esta refeição já foi concluída e está bloqueada nesse dia.');
      if (!selected || !preview || g <= 0) throw new Error('Escolha um alimento e a quantidade em gramas.');
      const entry = {
        id: uid(), date, meal, foodName: selected.name, grams: g,
        kcal: Math.round(preview.kcal), protein: preview.protein,
        fat: preview.fat, carbs: preview.carbs,
      };
      const next = { ...props.data, meals: [...props.data.meals, entry] };
      props.setData(next);
      await persistMeal(props.user, next, entry);
      setAddedNames([...addedNames, selected.name]);
      setSelected(null); setSearch('');
    });

  const lockMeal = (closeSheet: boolean) =>
    props.run(async () => {
      if (locked || entries.length === 0) return;
      setLocking(true);
      try {
        const lock = { id: uid(), date, meal };
        const next: AppData = {
          ...props.data,
          mealLocks: [...(props.data.mealLocks ?? []), lock],
        };
        props.setData(next);
        await persistMealLock(props.user, next, lock);
        if (closeSheet) {
          setShowAdd(false);
          setAddedNames([]);
          setSelected(null);
          setSearch('');
        }
      } finally {
        setLocking(false);
      }
    });

  const addCustom = () =>
    props.run(async () => {
      if (!custom.name.trim()) throw new Error('Digite o nome do alimento.');
      const food: Food = {
        id: uid(), name: custom.name.trim(), kcal: num(custom.kcal) ?? 0,
        protein: num(custom.protein) ?? 0, fat: num(custom.fat) ?? 0,
        carbs: num(custom.carbs) ?? 0, custom: true,
      };
      const next = { ...props.data, customFoods: [...props.data.customFoods, food] };
      props.setData(next);
      await persistCustomFood(props.user, next, food);
      setSelected(food); setShowCustom(false);
      setCustom({ name: '', kcal: '', protein: '', fat: '', carbs: '' });
    });

  const removeEntry = (id: string) =>
    props.run(async () => {
      // apagar continua possível mesmo bloqueado; apagar o último desbloqueia
      const remaining = props.data.meals.filter((m) => m.id !== id);
      const lock = (props.data.mealLocks ?? []).find((l) => l.date === date && l.meal === meal);
      const unlock = !!lock && !remaining.some((m) => m.date === date && m.meal === meal);
      const next: AppData = {
        ...props.data,
        meals: remaining,
        mealLocks: unlock
          ? (props.data.mealLocks ?? []).filter((l) => l.id !== lock.id)
          : props.data.mealLocks,
      };
      props.setData(next);
      await deleteRow(props.user, next, 'meal_entries', id);
      if (unlock && lock) await deleteRow(props.user, next, 'meal_locks', lock.id);
    });

  const longDate = (() => {
    const d = new Date(date + 'T12:00:00');
    const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
    const text = `${weekdays[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()].toLowerCase()} de ${d.getFullYear()}`;
    return isToday ? `Hoje · ${text}` : text.charAt(0).toUpperCase() + text.slice(1);
  })();

  return (
    <View style={s.flex1}>
      <View style={[s.pageHead, s.rowBetween]}>
        <View style={[s.flex1, { marginRight: 8 }]}>
          <Text style={s.pageTitle}>Refeições</Text>
          <Text style={s.pageSub}>{longDate}</Text>
        </View>
        {!isToday && (
          <Pressable style={s.todayPillBtn} onPress={() => changeDate(todayISO(), 1)}>
            <Text style={s.todayPillBtnText}>Hoje</Text>
          </Pressable>
        )}
      </View>
      <View style={s.pageBody}>
        <ScrollView contentContainerStyle={s.pageScroll} keyboardShouldPersistTaps="handled">
          <Animated.View style={{
            opacity: stripAnim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
            transform: [{ translateX: stripAnim.interpolate({ inputRange: [0, 1], outputRange: [slideDir.current * 32, 0] }) }],
          }}>
            <View style={s.dateRow}>
              <Pressable style={s.arrow} onPress={() => changeDate(addDays(date, -5), -1)}>
                <ChevronLeft size={20} color={INK} strokeWidth={2.4} />
              </Pressable>
              {[-2, -1, 0, 1, 2].map((offset) => {
                const d = addDays(date, offset);
                const active = offset === 0;
                return (
                  <Pressable
                    key={d}
                    style={[s.dateBox, active && s.dateBoxActive, active && { transform: [{ scale: 1.04 }] }]}
                    onPress={() => changeDate(d, offset > 0 ? 1 : -1)}
                  >
                    <Text style={[s.dateWeek, active && s.dateWeekActive]}>
                      {['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d + 'T12:00:00').getDay()]}
                    </Text>
                    <Text style={[s.dateNum, active && s.dateTextActive]}>{Number(d.split('-')[2])}</Text>
                    {d === todayISO() && <View style={[s.todayDot, active && { backgroundColor: '#fff' }]} />}
                  </Pressable>
                );
              })}
              <Pressable style={s.arrow} onPress={() => changeDate(addDays(date, 5), 1)}>
                <ChevronRight size={20} color={INK} strokeWidth={2.4} />
              </Pressable>
            </View>
          </Animated.View>
          <Animated.View style={{
            opacity: contentAnim,
            transform: [{ translateX: contentAnim.interpolate({ inputRange: [0, 1], outputRange: [slideDir.current * 44.8, 0] }) }],
          }}>
            <View style={s.totalCard}>
              {estimate ? (() => {
                const remaining = estimate.target - totals.kcal;
                const targetPercent = Math.round((totals.kcal / estimate.target) * 100);
                const goal = GOALS.find((g) => g.key === props.data.profile.goal) ?? GOALS[1];
                const goalSuffix = props.data.profile.goal === 'perder'
                  ? 'pra perder peso aos poucos'
                  : props.data.profile.goal === 'ganhar'
                    ? 'pra ganhar massa aos poucos'
                    : 'pra manter o peso';
                return (
                  <>
                    <View style={s.rowBetween}>
                      <View style={s.flex1}>
                        <Text style={s.totalLabel}>Total do dia</Text>
                        <Text style={s.totalValue}>
                          {fmt(totals.kcal)} <Text style={s.totalValueDim}>de {fmt(estimate.target)} kcal</Text>
                        </Text>
                      </View>
                      {remaining > 0 ? (
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={s.remainingLabel}>Faltam</Text>
                          <Text style={s.remainingValue}>{fmt(remaining)} kcal</Text>
                        </View>
                      ) : remaining < 0 ? (
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={s.overValue}>{fmt(Math.abs(remaining))} kcal</Text>
                          <Text style={s.overLabel}>Acima da meta</Text>
                        </View>
                      ) : (
                        <Text style={s.remainingValue}>Meta batida</Text>
                      )}
                    </View>
                    <View
                      style={s.goalTrack}
                      accessibilityRole="progressbar"
                      accessibilityLabel="Progresso da meta de kcal do dia"
                      accessibilityValue={{
                        min: 0, max: estimate.target,
                        now: Math.min(Math.round(totals.kcal), estimate.target),
                      }}
                    >
                      <View style={[
                        s.goalFill,
                        {
                          width: `${Math.min(targetPercent, 100)}%`,
                          backgroundColor: remaining < 0 ? '#e4572e' : '#7fb069',
                        },
                      ]} />
                    </View>
                    <View style={s.rowBetween}>
                      <Text style={s.goalMetaText}>{targetPercent}% da meta</Text>
                      <Text style={s.goalMetaText}>Meta: {goal.metaLabel}</Text>
                    </View>
                    {estimate.workoutBurn > 0 ? (
                      <View style={s.workoutBurnRow}>
                        <Flame size={15} color="#4d7c0f" strokeWidth={2.4} />
                        <Text style={s.workoutBurnText}>
                          +{fmt(estimate.workoutBurn)} kcal do treino {isToday ? 'de hoje' : 'desse dia'} somadas à meta
                        </Text>
                      </View>
                    ) : (
                      <Text style={s.noWorkoutBurnText}>
                        {isToday
                          ? 'Treinar hoje soma o gasto do treino na sua meta.'
                          : 'Sem treino registrado nesse dia: nada somado à meta.'}
                      </Text>
                    )}
                    <MacroBars light protein={totals.protein} fat={totals.fat} carbs={totals.carbs} />
                    <Text style={s.estimateText}>
                      Seu gasto estimado {isToday ? 'de hoje' : 'desse dia'}: {fmt(estimate.dailyBurn)} kcal
                      {estimate.workoutBurn > 0
                        ? ` (base de ${fmt(estimate.baseBurn)} + ${fmt(estimate.workoutBurn)} do treino)`
                        : ''} · Meta de {fmt(estimate.target)} kcal {goalSuffix}. Base: TMB de {fmt(estimate.tmb)} kcal · atividade {estimate.activityLabel} ({estimate.workoutDays} {estimate.workoutDays === 1 ? 'dia' : 'dias'} de treino nos últimos 7 dias). O treino do dia soma na meta: cardio pelos minutos e seu peso, musculação pelas séries. É uma estimativa, não substitui nutricionista.
                    </Text>
                  </>
                );
              })() : (
                <>
                  <Text style={s.totalDay}>
                    Total do dia: {fmt(totals.kcal)} kcal
                    <Text style={s.totalDayDate}>{'  '}{fmtDateShort(date)}</Text>
                  </Text>
                  <Text style={s.estimateText}>
                    Registre seu peso e complete idade e altura nas Configurações para ver seu gasto diário estimado e sua meta de kcal aqui.
                  </Text>
                  <MacroBars light protein={totals.protein} fat={totals.fat} carbs={totals.carbs} />
                </>
              )}
            </View>
            <View style={s.mealSegment}>
              {MEALS.map((m) => (
                <Pressable key={m.key} style={[s.mealSegmentItem, meal === m.key && s.mealSegmentItemActive]} onPress={() => setMeal(m.key)}>
                  <Text style={[s.mealSegmentText, meal === m.key && s.mealSegmentTextActive]}>
                    {m.key === 'cafe' ? 'CAFÉ DA\nMANHÃ' : m.label.toUpperCase()}
                  </Text>
                  {isMealLocked(props.data, date, m.key) && (
                    <Lock size={12} color={meal === m.key ? INK : GRAY} strokeWidth={2.6} />
                  )}
                </Pressable>
              ))}
            </View>

            {locked && (
              <View style={[s.lockBanner, { marginTop: 16 }]}>
                <Lock size={15} color={GRAY} strokeWidth={2.4} />
                <Text style={s.lockBannerText}>
                  {mealLabel} {isToday ? 'de hoje' : `de ${fmtDateShort(date)}`} concluído e bloqueado — abaixo está o que você comeu. Um novo registro desbloqueia no dia seguinte. Apagar um alimento continua possível para corrigir.
                </Text>
              </View>
            )}
            {entries.length === 0 && (
              <View style={s.emptyCard}>
                <View style={s.emptyIconBox}><UtensilsCrossed size={28} color={INK} strokeWidth={2.2} /></View>
                <Text style={s.emptyCardText}>Nada registrado em {mealLabelLower} neste dia.</Text>
              </View>
            )}
            {entries.map((m) => (
              <View key={m.id} style={s.foodCard}>
                <View style={s.rowBetween}>
                  <View style={[s.rowGap, { alignItems: 'center' }]}>
                    <View style={s.letterBox}><Text style={s.letter}>{m.foodName.charAt(0).toUpperCase()}</Text></View>
                    <View>
                      <Text style={s.foodName} numberOfLines={1}>{m.foodName}</Text>
                      <Text style={s.foodSub}>{fmt(m.kcal)} kcal – {fmt(m.grams)}g</Text>
                    </View>
                  </View>
                  <Pressable style={s.foodTrash} onPress={() => removeEntry(m.id)} accessibilityLabel="Excluir alimento">
                    <Trash2 size={18} color="rgba(255,255,255,0.6)" strokeWidth={2.2} />
                  </Pressable>
                </View>
                <MacroBars protein={m.protein} fat={m.fat} carbs={m.carbs} />
              </View>
            ))}

            {locked ? (
              <View style={s.lockedMealBtn}>
                <Lock size={19} color={GRAY} strokeWidth={2.4} />
                <Text style={s.lockedMealBtnText}>Refeição bloqueada</Text>
              </View>
            ) : (
              <>
                <Pressable style={s.btnDark} onPress={() => setShowAdd(true)}>
                  <Plus size={20} color="#fff" strokeWidth={2.6} />
                  <Text style={s.btnDarkText}>Adicionar alimento</Text>
                </Pressable>
                {entries.length > 0 && (
                  <Pressable
                    style={s.concludeBtn}
                    onPress={() => lockMeal(false)}
                    disabled={props.busy || locking}
                  >
                    <Lock size={17} color={INK} strokeWidth={2.4} />
                    <Text style={s.concludeBtnText}>
                      {locking ? 'Concluindo…' : `Concluir e bloquear ${mealLabelLower} ${isToday ? 'de hoje' : 'desse dia'}`}
                    </Text>
                  </Pressable>
                )}
              </>
            )}
            <Sheet visible={showAdd} onClose={() => { setShowAdd(false); setAddedNames([]); }}>
            <Text style={s.sheetTitle}>Adicionar em {mealLabelLower}</Text>
            <Field label="Buscar alimento" value={search} onChange={setSearch} placeholder="Ex.: frango, arroz, ovo" />
            {foods.map((f) => (
              <Pressable key={f.id} style={[s.foodPick, selected?.id === f.id && s.foodPickActive]} onPress={() => setSelected(f)}>
                <View style={s.letterBoxDark}><Text style={s.letterDark}>{f.name.charAt(0).toUpperCase()}</Text></View>
                <View style={s.flex1}>
                  <Text style={[s.foodPickName, selected?.id === f.id && s.foodPickNameActive]}>{f.name}</Text>
                  <Text style={[s.foodPickSub, selected?.id === f.id && s.foodPickSubActive]}>{fmt(f.kcal)} kcal · {fmt(f.protein, 1)} g proteína / 100 g</Text>
                </View>
              </Pressable>
            ))}
            {selected && preview && (
              <View style={s.draftBox}>
                <Text style={s.draftTitle}>{selected.name}</Text>
                <Field label="Quantidade" keyboard="numeric" suffix="g" value={grams} onChange={setGrams} />
                <Text style={s.draftLine}>
                  {fmt(preview.kcal)} kcal · Proteína {fmt(preview.protein, 1)} g · Gorduras {fmt(preview.fat, 1)} g · Carboidrato {fmt(preview.carbs, 1)} g
                </Text>
                <Pressable style={s.btnDark} onPress={addEntry} disabled={props.busy}>
                  <Text style={s.btnDarkText}>{props.busy ? 'Adicionando…' : 'Confirmar alimento'}</Text>
                </Pressable>
              </View>
            )}
            {addedNames.length > 0 && (
              <View style={[s.copyNotice, { marginTop: 16 }]}>
                <Text style={s.copyNoticeText}>
                  Adicionado: {addedNames.join(', ')}. Adicione outro alimento ou conclua a refeição.
                </Text>
              </View>
            )}
            <Pressable
              style={[s.concludeSheetBtn, entries.length === 0 && { opacity: 0.4 }]}
              onPress={() => lockMeal(true)}
              disabled={entries.length === 0 || props.busy || locking}
            >
              <Lock size={19} color={INK} strokeWidth={2.4} />
              <Text style={s.concludeSheetBtnText}>
                {locking ? 'Concluindo…' : 'Concluir e bloquear refeição'}
              </Text>
            </Pressable>
            <Text style={s.lockNote}>
              Ao concluir, a refeição fica bloqueada nesse dia mostrando o que você comeu, e desbloqueia no dia seguinte. Fechar sem concluir deixa aberto para adicionar depois. Valores de referência da Tabela TACO (NEPA/UNICAMP), por 100 g.
            </Text>
            <Pressable style={s.btnOutline} onPress={() => setShowCustom(!showCustom)}>
              <Text style={s.btnOutlineText}>{showCustom ? 'Fechar cadastro de alimento' : 'Cadastrar alimento meu'}</Text>
            </Pressable>
            {showCustom && (
              <View>
                <Field label="Nome do alimento" value={custom.name} onChange={(v) => setCustom({ ...custom, name: v })} />
                <Field label="Calorias por 100 g" keyboard="numeric" suffix="kcal" value={custom.kcal} onChange={(v) => setCustom({ ...custom, kcal: v })} />
                <Field label="Proteína por 100 g" keyboard="numeric" suffix="g" value={custom.protein} onChange={(v) => setCustom({ ...custom, protein: v })} />
                <Field label="Gorduras por 100 g" keyboard="numeric" suffix="g" value={custom.fat} onChange={(v) => setCustom({ ...custom, fat: v })} />
                <Field label="Carboidrato por 100 g" keyboard="numeric" suffix="g" value={custom.carbs} onChange={(v) => setCustom({ ...custom, carbs: v })} />
                <Pressable style={s.btnDark} onPress={addCustom} disabled={props.busy}>
                  <Text style={s.btnDarkText}>Salvar alimento</Text>
                </Pressable>
              </View>
            )}
            </Sheet>
          </Animated.View>
        </ScrollView>
      </View>
    </View>
  );
}

// ---------------- evolução ----------------
function EvolutionScreen(props: {
  user: SessionUser; data: AppData; setData: (d: AppData) => void;
  run: (fn: () => Promise<void>) => Promise<void>; busy: boolean;
}) {
  const [weight, setWeight] = useState('');
  const [measureDate, setMeasureDate] = useState(fmtDate(todayISO()));
  const [measureValues, setMeasureValues] = useState<Record<string, string>>({});
  const weights = [...props.data.weights].sort((a, b) => a.date.localeCompare(b.date));
  const last = weights[weights.length - 1];
  const heightM = props.data.profile.heightCm ? props.data.profile.heightCm / 100 : null;
  const imc = last && heightM ? last.kg / (heightM * heightM) : null;
  const maxKg = Math.max(1, ...weights.map((w) => w.kg));
  const measurements = [...props.data.measurements].sort((a, b) => b.date.localeCompare(a.date));

  const saveWeight = () =>
    props.run(async () => {
      const kg = num(weight);
      if (!kg) throw new Error('Digite seu peso em kg.');
      const entry = { id: uid(), date: todayISO(), kg };
      const next = { ...props.data, weights: [...props.data.weights, entry] };
      props.setData(next);
      await persistWeight(props.user, next, entry);
      setWeight('');
      Alert.alert('Peso registrado!', `${fmt(kg, 1)} kg em ${fmtDate(entry.date)}.`);
    });

  const lastMeasure = measurements[0];
  const prevMeasure = measurements[1];
  const saveMeasures = () =>
    props.run(async () => {
      const [d, mo, y] = measureDate.split('/').map(Number);
      const iso = y && mo && d
        ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
        : todayISO();
      const m: Measurement = {
        id: uid(), date: iso, neck: null, waist: null, abdomen: null, hip: null,
        armRelaxed: null, armFlexed: null, thigh: null, calf: null, chest: null,
      };
      for (const f of MEASURE_FIELDS) m[f.key] = num(measureValues[f.key] ?? '');
      const next = { ...props.data, measurements: [...props.data.measurements, m] };
      props.setData(next);
      await persistMeasurement(props.user, next, m);
      setMeasureValues({});
      Alert.alert('Medidas salvas!', 'Suas medidas do mês foram registradas.');
    });
  const removeMeasure = (id: string) =>
    props.run(async () => {
      const next = { ...props.data, measurements: props.data.measurements.filter((m) => m.id !== id) };
      props.setData(next);
      await deleteRow(props.user, next, 'measurement_logs', id);
    });

  return (
    <View style={s.flex1}>
      <View style={s.pageHead}>
        <Text style={s.pageTitle}>Evolução</Text>
        <Text style={s.pageSub}>Peso toda semana · medidas todo mês</Text>
      </View>
      <View style={s.pageBody}>
        <ScrollView contentContainerStyle={s.pageScroll} keyboardShouldPersistTaps="handled">
          <View style={s.rowGap}>
            <View style={[s.statCard, s.flex1]}>
              <Text style={s.statNum}>{last ? `${fmt(last.kg, 1)} kg` : '—'}</Text>
              <Text style={s.statLabel}>Peso atual</Text>
            </View>
            <View style={[s.statCard, s.flex1]}>
              <Text style={s.statNum}>{imc ? fmt(imc, 1) : '—'}</Text>
              <Text style={s.statLabel}>IMC</Text>
            </View>
          </View>

          <View style={s.sectionIconRow}><Scale size={22} color={INK} strokeWidth={2.4} /><Text style={s.sectionDarkInline}>Peso semanal</Text></View>
          <Field label="Peso de hoje" keyboard="numeric" suffix="kg" placeholder="Ex.: 81,4" value={weight} onChange={setWeight} />
          <Pressable style={s.btnDark} onPress={saveWeight} disabled={props.busy}>
            <Text style={s.btnDarkText}>Salvar peso</Text>
          </Pressable>

          {weights.length > 1 && (() => {
            const W = Dimensions.get('window').width - 68;
            const H = 150;
            const min = Math.min(...weights.map((w) => w.kg));
            const max = Math.max(...weights.map((w) => w.kg));
            const span = Math.max(1, max - min);
            const pts = weights.map((w, i) => [
              16 + (i * (W - 32)) / (weights.length - 1),
              H - 18 - ((w.kg - min) / span) * (H - 40),
            ] as const);
            return (
              <>
                <Text style={s.sectionDark}>Gráfico de peso</Text>
                <Svg width={W} height={H}>
                  {[0.25, 0.5, 0.75].map((f) => (
                    <SvgLine key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="#e7e8e3" strokeWidth={1} strokeDasharray="4 4" />
                  ))}
                  <Polyline
                    points={pts.map(([x, y]) => `${x},${y}`).join(' ')}
                    fill="none" stroke={INK} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round"
                  />
                  {pts.map(([x, y], i) => (
                    <SvgCircle key={i} cx={x} cy={y} r={4} fill={INK} />
                  ))}
                </Svg>
              </>
            );
          })()}
          {weights.length > 0 && (
            <>
              <Text style={s.sectionDark}>Histórico de peso</Text>
              {[...weights].reverse().slice(0, 12).map((w) => (
                <View key={w.id} style={s.weightRow}>
                  <Text style={s.weightDate}>{fmtDate(w.date)}</Text>
                  <View style={s.weightTrack}>
                    <View style={[s.weightFill, { width: `${(w.kg / maxKg) * 100}%` }]} />
                  </View>
                  <Text style={s.weightKg}>{fmt(w.kg, 1)} kg</Text>
                </View>
              ))}
            </>
          )}

          <View style={[s.sectionIconRow, { marginTop: 40, marginBottom: 0 }]}>
            <Ruler size={22} color={INK} strokeWidth={2} />
            <Text style={s.sectionDarkInline}>Medidas mensais</Text>
          </View>
          {lastMeasure ? (
            <View style={s.lastMeasureCard}>
              <Text style={s.lastMeasureHead}>
                Últimas medidas · {fmtDateShort(lastMeasure.date)}
                {prevMeasure ? ` · comparando com ${fmtDateShort(prevMeasure.date)}` : ''}
              </Text>
              <View style={s.lastMeasureGrid}>
                {MEASURE_FIELDS.map((f) => {
                  const v = lastMeasure[f.key];
                  const pv = prevMeasure ? prevMeasure[f.key] : null;
                  const delta = v != null && pv != null ? v - pv : null;
                  return (
                    <View key={f.key} style={s.lastMeasureItem}>
                      <Text style={s.lastMeasureLabel}>{f.label}</Text>
                      <Text style={s.lastMeasureValue}>
                        {v == null ? '—' : `${fmt(v, Number.isInteger(v) ? 0 : 1)} cm`}
                        {delta != null && (
                          <Text style={s.lastMeasureDelta}>
                            {'  '}{delta === 0 ? '0 cm' : `${delta > 0 ? '+' : '−'}${fmt(Math.abs(delta), Number.isInteger(delta) ? 0 : 1)} cm`}
                          </Text>
                        )}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : (
            <View style={s.measuresEmpty}>
              <Text style={s.measuresEmptyText}>
                Nenhuma medida registrada ainda. Meça uma vez por mês, sempre nos mesmos pontos.
              </Text>
            </View>
          )}

          <View style={{ marginTop: 20 }}>
            <Text style={s.label}>Data das medidas</Text>
            <View style={s.dateFieldRow}>
              <TextInput
                style={[s.dateFieldInput, s.flex1]}
                value={measureDate}
                onChangeText={setMeasureDate}
                keyboardType="numeric"
                placeholder="dd/mm/aaaa"
                placeholderTextColor={GRAY}
              />
              <Calendar size={20} color={INK} strokeWidth={2} />
            </View>
          </View>

          <View style={s.measuresGrid2}>
            {MEASURE_FIELDS.map((f) => (
              <View key={f.key} style={s.measureCell2}>
                <Text style={s.label}>{f.label} (cm)</Text>
                <View style={s.inputRow}>
                  <TextInput
                    style={[s.input, s.flex1]}
                    value={measureValues[f.key] ?? ''}
                    onChangeText={(v) => setMeasureValues({ ...measureValues, [f.key]: v })}
                    placeholder="—"
                    placeholderTextColor={GRAY}
                    keyboardType="numeric"
                  />
                </View>
              </View>
            ))}
          </View>

          <Pressable style={[s.btnDark, { marginTop: 20 }]} onPress={saveMeasures} disabled={props.busy}>
            <Text style={s.btnDarkText}>{props.busy ? 'Salvando…' : 'Salvar medidas'}</Text>
          </Pressable>

          {measurements.length > 0 && (
            <View style={s.measureHistory}>
              {measurements.map((m) => (
                <View key={m.id} style={s.measureHistoryItem}>
                  <Text style={s.measureHistoryDate}>{fmtDate(m.date)}</Text>
                  <View style={s.measureHistoryRight}>
                    {m.waist != null && <Text style={s.measureHistoryVal}>Cintura {fmt(m.waist, Number.isInteger(m.waist) ? 0 : 1)} cm</Text>}
                    {m.abdomen != null && <Text style={s.measureHistoryVal}>Abdômen {fmt(m.abdomen, Number.isInteger(m.abdomen) ? 0 : 1)} cm</Text>}
                    <Pressable style={s.measureDelete} onPress={() => removeMeasure(m.id)} accessibilityLabel="Apagar medidas">
                      <Trash2 size={16} color="#dc2626" strokeWidth={2} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

// ---------------- relatório ----------------
function ReportScreen(props: {
  data: AppData; run: (fn: () => Promise<void>) => Promise<void>; busy: boolean;
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const report = buildReport(props.data, year, month);
  const isCurrentMonth = year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth());

  const move = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  return (
    <View style={s.flex1}>
      <View style={s.pageHead}>
        <Text style={s.pageTitle}>Relatório do mês</Text>
        <Text style={s.pageSub}>Seu mês em cargas, peso, medidas e alimentação</Text>
      </View>
      <View style={s.pageBody}>
        <ScrollView contentContainerStyle={s.pageScroll}>
          <View style={s.monthSelector}>
            <Pressable style={s.monthArrow} onPress={() => move(-1)} accessibilityLabel="Mês anterior">
              <ChevronLeft size={20} color={INK} strokeWidth={2} />
            </Pressable>
            <Text style={s.monthLabel}>{report.label}</Text>
            <Pressable
              style={[s.monthArrow, isCurrentMonth && { opacity: 0.4 }]}
              onPress={() => move(1)}
              disabled={isCurrentMonth}
              accessibilityLabel="Próximo mês"
            >
              <ChevronRight size={20} color={INK} strokeWidth={2} />
            </Pressable>
          </View>
          <Pressable
            style={s.btnDark}
            disabled={props.busy}
            onPress={() => props.run(async () => { await generateReportPdf(props.data, year, month); })}
          >
            <FileDown size={22} color="#fff" strokeWidth={2.4} /><Text style={s.btnDarkText}>{props.busy ? 'Gerando…' : 'Gerar PDF do relatório'}</Text>
          </Pressable>

          <View style={[s.rowGap, { marginTop: 16 }]}>
            <View style={[s.statCard, s.flex1]}>
              <Text style={s.statNum}>{report.workoutsCount}</Text>
              <Text style={s.statLabel}>Treinos no mês</Text>
            </View>
            <View style={[s.statCard, s.flex1]}>
              <Text style={s.statNum}>
                {report.weightDiff == null ? '—' : `${report.weightDiff > 0 ? '+' : ''}${fmt(report.weightDiff, 1)} kg`}
              </Text>
              <Text style={s.statLabel}>Variação de peso</Text>
            </View>
          </View>
          <View style={s.rowGap}>
            <View style={[s.statCard, s.flex1]}>
              <Text style={s.statNum}>{report.avgKcal == null ? '—' : fmt(report.avgKcal)}</Text>
              <Text style={s.statLabel}>Kcal/dia (média)</Text>
            </View>
            <View style={[s.statCard, s.flex1]}>
              <Text style={s.statNum}>{report.avgProtein == null ? '—' : `${fmt(report.avgProtein)} g`}</Text>
              <Text style={s.statLabel}>Proteína/dia (média)</Text>
            </View>
          </View>

          <View style={s.sectionIconRow}><Dumbbell size={22} color={INK} strokeWidth={2.4} /><Text style={s.sectionDarkInline}>Evolução das cargas</Text></View>
          {report.loads.length === 0 && <Text style={s.empty}>Sem treinos com carga neste mês.</Text>}
          {report.loads.map((l) => (
            <View key={l.exercise} style={s.historyCard}>
              <View style={s.rowBetween}>
                <Text style={s.historyTitle}>{l.exercise}</Text>
                <Text style={[s.historyTitle, { color: l.diff > 0 ? '#1a9e54' : '#666' }]}>
                  {l.diff > 0 ? '+' : ''}{fmt(l.diff)} kg
                </Text>
              </View>
              <Text style={s.historyLine}>{fmt(l.first)} kg → {fmt(l.last)} kg</Text>
            </View>
          ))}

          <View style={s.sectionIconRow}><TrendingUp size={22} color={INK} strokeWidth={2.4} /><Text style={s.sectionDarkInline}>Leitura do mês</Text></View>
          <View style={s.readingBox}><Text style={s.readingText}>{report.reading}</Text></View>
          <Text style={s.hint}>
            O VanFit é um acompanhamento para te ajudar a evoluir. Ele não substitui um nutricionista ou personal trainer.
          </Text>
        </ScrollView>
      </View>
    </View>
  );
}

// ---------------- estilos ----------------
// Design fiel aos prints de referência do Vinicius e ao VanFit aprovado:
// fundo branco, cúpula/cabeçalho preto curvo, Nunito, rótulos espaçados,
// campos cinza-esverdeados, botões pretos e cartões pretos de alimento.
const INK = '#16181a';
const GRAY = '#6e7276';
const FIELD = '#eef0ea';
const FIELD_DARK = '#d9dbd5';
const R = 'Nunito_400Regular';
const SB = 'Nunito_600SemiBold';
const B = 'Nunito_700Bold';
const XB = 'Nunito_800ExtraBold';
const BK = 'Nunito_900Black';

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  rootDark: { flex: 1, backgroundColor: INK },
  flex1: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', backgroundColor: INK },
  logo: { color: '#fff', fontSize: 42, fontFamily: BK },
  // apresentação
  introWrap: { flex: 1, paddingHorizontal: 24, paddingBottom: 24 },
  introCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  introImage: { width: '100%', maxWidth: 340, height: 372, borderRadius: 36 },
  introTitle: { color: '#fff', fontSize: 30, lineHeight: 36, fontFamily: BK, marginTop: 32, textAlign: 'center' },
  introText: { color: 'rgba(255,255,255,0.7)', fontSize: 16, fontFamily: SB, lineHeight: 26, marginTop: 12, textAlign: 'center', maxWidth: 384 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24 },
  dot: { width: 8, height: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotActive: { backgroundColor: '#fff', width: 36, height: 8, borderRadius: 999 },
  btnIntroBack: { backgroundColor: '#fff', borderRadius: 999, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  btnIntroBackText: { color: GRAY, fontSize: 18, lineHeight: 28, fontFamily: XB },
  btnIntroNext: { backgroundColor: '#3a3d40', borderRadius: 999, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  btnIntroNextText: { color: '#fff', fontSize: 18, lineHeight: 28, fontFamily: XB },
  rowGap: { flexDirection: 'row', gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  // botões
  btnDark: { backgroundColor: INK, borderRadius: 999, minHeight: 56, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, marginTop: 24 },
  btnDarkText: { color: '#fff', fontSize: 18, lineHeight: 28, fontFamily: XB },
  btnOutline: { borderWidth: 2, borderColor: '#d9dbd5', borderStyle: 'dashed', borderRadius: 999, minHeight: 48, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, marginTop: 12 },
  btnOutlineText: { color: INK, fontSize: 16, lineHeight: 24, fontFamily: XB },
  btnStep: { backgroundColor: INK, borderRadius: 999, minHeight: 56, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center' },
  btnStepText: { color: '#fff', fontSize: 18, lineHeight: 28, fontFamily: XB },
  stepFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 40 },
  stepLabel: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: B, letterSpacing: 2 },
  // cúpula preta + título (conta, dados iniciais, medidas)
  domeWrap: { height: 132, backgroundColor: INK },
  sheetCurve: { position: 'absolute', bottom: 0, left: 0 },
  sheetBody: { flex: 1, backgroundColor: '#fff' },
  backArrow: { position: 'absolute', left: 20, top: 16, zIndex: 2 },
  avatarBox: {
    alignSelf: 'center', marginTop: -56, width: 112, height: 112, borderRadius: 28,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  shellTitle: { color: INK, fontSize: 36, lineHeight: 40, fontFamily: BK, textAlign: 'center', paddingHorizontal: 24 },
  shellSub: { color: GRAY, fontSize: 16, lineHeight: 24, fontFamily: SB, textAlign: 'center', marginTop: 12 },
  shellScroll: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 40 },
  pageScroll: { paddingHorizontal: 20, paddingBottom: 128 },
  label: { fontSize: 12, lineHeight: 16, fontFamily: B, color: GRAY, letterSpacing: 1.7, textTransform: 'uppercase', marginBottom: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: FIELD_DARK, borderRadius: 22, paddingHorizontal: 20, minHeight: 56 },
  input: { outlineWidth: 0, minWidth: 0, paddingVertical: 14, fontSize: 18, lineHeight: 28, fontFamily: B, color: INK },
  suffix: { color: GRAY, fontFamily: SB },
  link: { color: INK, fontFamily: XB, textAlign: 'center', marginTop: 20, fontSize: 16, lineHeight: 24 },
  hint: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: SB, marginTop: 16, textAlign: 'center' },
  // segmentado homem/mulher
  segment: { flexDirection: 'row', gap: 8, marginTop: 28, marginBottom: 24 },
  segmentItem: { flex: 1, borderRadius: 999, minHeight: 48, backgroundColor: FIELD_DARK, alignItems: 'center', justifyContent: 'center' },
  segmentItemActive: {
    backgroundColor: '#fff',
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  segmentText: { color: GRAY, fontFamily: XB, fontSize: 18, lineHeight: 28 },
  segmentTextActive: { color: INK },
  measuresGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  measureCell: { width: '48%' },
  // chips de categoria / sugestões
  chip: { backgroundColor: '#eef0ea', borderRadius: 999, minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  chipActive: { backgroundColor: INK },
  chipText: { color: INK, fontFamily: XB, fontSize: 15 },
  chipTextActive: { color: '#fff' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  suggest: { backgroundColor: FIELD, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 14 },
  suggestText: { color: '#333836', fontSize: 13, fontFamily: SB },
  // home
  homeScroll: { paddingBottom: 36 },
  homeHead: {
    backgroundColor: INK, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 0,
  },
  headerCurve: { marginTop: 0 },
  homeAvatar: {
    width: 64, height: 64, borderRadius: 20, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  homeAvatarLetter: { fontSize: 20, lineHeight: 28, fontFamily: BK, color: INK },
  homeDate: { color: 'rgba(255,255,255,0.5)', fontSize: 14, lineHeight: 20, fontFamily: B },
  homeName: { color: '#fff', fontSize: 24, lineHeight: 32, fontFamily: BK },
  homeStreak: { color: 'rgba(255,255,255,0.6)', fontSize: 14, lineHeight: 20, fontFamily: B },
  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#55595c',
    borderRadius: 999, paddingLeft: 20, paddingRight: 20, marginTop: 24, height: 56,
  },
  searchInput: { outlineWidth: 0, flex: 1, color: '#fff', fontSize: 18, lineHeight: 28, fontFamily: B },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  settingsBtn: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: '#2a2d2f',
    alignItems: 'center', justifyContent: 'center',
  },
  todayCard: { backgroundColor: INK, borderRadius: 32, padding: 20 },
  todayLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 14, lineHeight: 20, fontFamily: B },
  todayKcal: { color: '#fff', fontSize: 30, lineHeight: 36, fontFamily: BK },
  todayKcalUnit: { fontSize: 16, lineHeight: 24, fontFamily: B, color: 'rgba(255,255,255,0.6)' },
  todayWorkout: { color: 'rgba(255,255,255,0.6)', fontSize: 14, lineHeight: 20, fontFamily: B },
  todayMacros: { flexDirection: 'row', marginTop: 16, marginBottom: 20, gap: 12 },
  todayMacro: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  todayMacroBar: { width: 6, height: 38, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.25)' },
  todayMacroValue: { color: '#fff', fontSize: 14, lineHeight: 18, fontFamily: BK },
  todayMacroLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11, lineHeight: 14, fontFamily: SB },
  todayBtnWhite: { backgroundColor: '#fff', borderRadius: 999, minHeight: 48, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  todayBtnWhiteText: { color: INK, fontSize: 15, fontFamily: XB },
  todayBtnDark: { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 999, minHeight: 48, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  todayBtnDarkText: { color: '#fff', fontSize: 15, fontFamily: XB },
  iconTextBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sectionIconRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 32, marginBottom: 16 },
  sectionDarkInline: { color: INK, fontSize: 24, lineHeight: 32, fontFamily: BK },
  homeBody: { paddingHorizontal: 20, paddingTop: 24 },
  section: { color: INK, fontSize: 24, lineHeight: 32, fontFamily: BK, marginTop: 32, marginBottom: 16 },
  sectionDark: { color: INK, fontSize: 24, lineHeight: 32, fontFamily: BK, marginTop: 32, marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' },
  catCard: { width: '47.6%', backgroundColor: '#eef0ea', borderRadius: 28, padding: 16 },
  catIconBox: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: INK,
    alignItems: 'center', justifyContent: 'center',
  },
  catName: { color: INK, fontSize: 18, lineHeight: 23, fontFamily: BK, marginTop: 12 },
  catCount: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: SB, marginTop: 2 },
  // abas internas
  pageHead: { paddingHorizontal: 20, paddingTop: 24 },
  pageTitle: { color: INK, fontSize: 30, lineHeight: 36, fontFamily: BK },
  pageSub: { color: GRAY, marginTop: 4, fontSize: 14, lineHeight: 20, fontFamily: B },
  pageBody: { flex: 1, backgroundColor: '#fff' },
  draftBox: { backgroundColor: INK, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 16, marginTop: 16 },
  draftTitle: { fontFamily: BK, fontSize: 16, lineHeight: 24, color: '#fff', marginBottom: 8 },
  draftLine: { color: 'rgba(255,255,255,0.7)', fontSize: 14, lineHeight: 20, fontFamily: SB },
  historyCard: { backgroundColor: '#eef0ea', borderRadius: 28, paddingHorizontal: 20, paddingVertical: 16, marginBottom: 12 },
  historyTitle: { fontFamily: BK, color: INK, fontSize: 18, lineHeight: 28 },
  historyLine: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: SB, marginTop: 2 },
  delete: { color: '#d33', fontFamily: B },
  deleteLight: { color: '#ff9d9d', fontFamily: B, fontSize: 13 },
  empty: { color: GRAY, fontSize: 16, lineHeight: 24, fontFamily: B, textAlign: 'center', backgroundColor: '#eef0ea', borderRadius: 28, paddingHorizontal: 20, paddingVertical: 24, marginTop: 20 },
  // faixa de 5 datas
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 20 },
  arrow: { width: 36, height: 44, borderRadius: 999, backgroundColor: '#eef0ea', alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 26, color: INK, fontFamily: BK },
  dateBox: {
    flex: 1, borderRadius: 20, backgroundColor: '#fff', paddingHorizontal: 4,
    paddingTop: 12, paddingBottom: 10,
    borderWidth: 1, borderColor: '#e7e8e3', alignItems: 'center', justifyContent: 'center',
  },
  dateBoxActive: { backgroundColor: INK, borderColor: INK },
  dateWeek: { fontSize: 11, fontFamily: BK, color: GRAY, letterSpacing: 0.3, textTransform: 'uppercase' },
  dateWeekActive: { color: 'rgba(255,255,255,0.6)' },
  dateNum: { fontSize: 20, lineHeight: 25, fontFamily: BK, color: INK },
  dateTextActive: { color: '#fff' },
  todayDot: { width: 6, height: 6, borderRadius: 999, backgroundColor: INK, marginTop: 4 },
  // segmentado de refeições
  mealSegment: {
    flexDirection: 'row', backgroundColor: '#d9dbd5', borderRadius: 999,
    padding: 4, marginTop: 20, gap: 4,
  },
  mealSegmentItem: { flex: 1, borderRadius: 999, minHeight: 44, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  mealSegmentItemActive: {
    backgroundColor: '#fff',
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  mealSegmentText: { color: GRAY, fontFamily: BK, fontSize: 13, lineHeight: 19.5, letterSpacing: 0.325, textAlign: 'center' },
  mealSegmentTextActive: { color: INK },
  // cartões pretos de alimento
  foodCard: { backgroundColor: INK, borderRadius: 30, paddingHorizontal: 20, paddingVertical: 16, marginTop: 12 },
  letterBox: {
    width: 64, height: 64, borderRadius: 18, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  letter: { fontSize: 24, lineHeight: 32, fontFamily: BK, color: INK },
  foodName: { color: '#fff', fontFamily: BK, fontSize: 18, lineHeight: 23 },
  foodSub: { color: 'rgba(255,255,255,0.5)', fontFamily: SB, fontSize: 14, lineHeight: 20 },
  macroRowV: { flexDirection: 'row', marginTop: 16, gap: 12 },
  macroCol: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  macroTrackV: {
    width: 6, height: 38, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden', justifyContent: 'flex-end',
  },
  macroFillV: { width: 6, borderRadius: 999 },
  macroValue: { color: '#fff', fontSize: 14, lineHeight: 18, fontFamily: BK },
  macroLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11, lineHeight: 14, fontFamily: SB },
  foodPick: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 22, backgroundColor: '#eef0ea', marginBottom: 8 },
  foodPickActive: { backgroundColor: INK },
  letterBoxDark: {
    width: 44, height: 44, borderRadius: 14, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  letterDark: { fontSize: 18, lineHeight: 28, fontFamily: BK, color: INK },
  foodPickName: { fontFamily: XB, fontSize: 16, lineHeight: 24, color: INK },
  foodPickNameActive: { color: '#fff' },
  foodPickSub: { color: GRAY, fontFamily: SB, fontSize: 14, lineHeight: 20 },
  foodPickSubActive: { color: 'rgba(255,255,255,0.75)' },
  // evolução / relatório
  statCard: { backgroundColor: INK, borderRadius: 32, paddingHorizontal: 20, paddingVertical: 20, marginBottom: 12 },
  statNum: { color: '#fff', fontSize: 30, lineHeight: 36, fontFamily: BK },
  statLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 12, lineHeight: 16, fontFamily: B, marginTop: 4 },
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  weightDate: { width: 84, color: '#666c69', fontFamily: SB, fontSize: 13 },
  weightTrack: { flex: 1, height: 12, borderRadius: 6, backgroundColor: '#eef0ea', overflow: 'hidden' },
  weightFill: { height: 12, borderRadius: 6, backgroundColor: INK },
  weightKg: { width: 68, textAlign: 'right', fontFamily: B, color: INK },
  monthSelector: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: FIELD, borderRadius: 999, padding: 6, marginTop: 16, height: 56,
  },
  monthArrow: {
    width: 44, height: 44, borderRadius: 999, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  monthLabel: { fontSize: 18, lineHeight: 28, fontFamily: BK, color: INK },
  // medidas mensais (oficial)
  lastMeasureCard: { backgroundColor: INK, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 16, marginTop: 16 },
  lastMeasureHead: { color: 'rgba(255,255,255,0.5)', fontSize: 14, lineHeight: 20, fontFamily: B },
  lastMeasureGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 10, marginTop: 12 },
  lastMeasureItem: { width: '47.4%', flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  lastMeasureLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 14, lineHeight: 20, fontFamily: SB, flexShrink: 1 },
  lastMeasureValue: { color: '#fff', fontSize: 16, lineHeight: 24, fontFamily: BK },
  lastMeasureDelta: { color: 'rgba(255,255,255,0.5)', fontSize: 12, lineHeight: 16, fontFamily: B },
  measuresEmpty: { backgroundColor: FIELD, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 24, marginTop: 16 },
  measuresEmptyText: { color: GRAY, fontSize: 16, lineHeight: 24, fontFamily: B, textAlign: 'center' },
  dateFieldRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: FIELD,
    borderRadius: 22, paddingHorizontal: 12, height: 52,
  },
  dateFieldInput: { outlineWidth: 0, minWidth: 0, fontSize: 16, lineHeight: 24, fontFamily: B, color: INK, paddingVertical: 14 },
  measuresGrid2: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 16, marginTop: 16 },
  measureCell2: { width: '47.7%' },
  measureHistory: { marginTop: 20, gap: 8 },
  measureHistoryItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: FIELD, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12,
  },
  measureHistoryDate: { color: GRAY, fontSize: 16, lineHeight: 24, fontFamily: B },
  measureHistoryRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  measureHistoryVal: { color: INK, fontSize: 14, lineHeight: 20, fontFamily: B },
  measureDelete: {
    width: 36, height: 36, borderRadius: 999, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  readingBox: { backgroundColor: '#eef5e9', borderRadius: 28, paddingHorizontal: 20, paddingVertical: 20 },
  readingText: { color: '#334155', fontFamily: SB, lineHeight: 24, fontSize: 16 },
  // barra inferior branca
  tabBar: {
    flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.95)', paddingTop: 8, paddingBottom: 18, paddingHorizontal: 8,
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
  tabItem: {
    flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, marginHorizontal: 2,
    borderRadius: 999, overflow: 'hidden', outlineWidth: 0,
  },
  tabItemPressed: { backgroundColor: '#eef0ea' },
  tabIconWrap: { width: 56, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  tabIconWrapActive: { backgroundColor: INK },
  tabText: { color: '#6e7276', fontSize: 11, fontFamily: BK },
  tabTextActive: { color: INK },
  // sheet inferior (.pop) e perfil
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheetWrap: { maxHeight: '92%' },
  sheet: {
    backgroundColor: '#fff', borderTopLeftRadius: 36, borderTopRightRadius: 36,
    paddingTop: 18, maxHeight: '100%',
  },
  sheetClose: { alignSelf: 'flex-end', marginRight: 20, width: 40, height: 40, borderRadius: 999, backgroundColor: '#eef0ea', alignItems: 'center', justifyContent: 'center' },
  sheetScroll: { paddingHorizontal: 20, paddingBottom: 40 },
  profileAvatar: {
    width: 64, height: 64, borderRadius: 20, backgroundColor: INK,
    alignItems: 'center', justifyContent: 'center',
  },
  profileLetter: { color: '#fff', fontSize: 20, lineHeight: 28, fontFamily: BK },
  profileName: { color: INK, fontSize: 18, lineHeight: 28, fontFamily: BK, textAlign: 'center', marginTop: 12 },
  logoutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24, minHeight: 48, borderRadius: 999, backgroundColor: '#eef0ea' },
  logoutText: { color: '#d33', fontSize: 16, lineHeight: 24, fontFamily: XB },
  // avisos da home
  notice: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 16, marginTop: 20 },
  noticeIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  noticeTitle: { color: INK, fontSize: 16, lineHeight: 24, fontFamily: BK },
  noticeText: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: SB },
  // dropdown de busca (.pop)
  searchDropdown: {
    backgroundColor: '#fff', borderRadius: 24, marginTop: 10, padding: 10,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  searchItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 10 },
  // refeições: vazio preto / total do dia
  emptyCard: { backgroundColor: INK, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 32, marginTop: 20, alignItems: 'center' },
  emptyIconBox: { width: 64, height: 64, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  emptyCardText: { color: 'rgba(255,255,255,0.7)', fontSize: 16, lineHeight: 24, fontFamily: B, textAlign: 'center', marginTop: 16 },
  totalDay: { color: INK, fontSize: 16, lineHeight: 24, fontFamily: BK },
  totalCard: { backgroundColor: '#eef0ea', borderRadius: 28, paddingHorizontal: 20, paddingVertical: 16, marginTop: 20 },
  // treinos expansível
  expandChevron: { },
  // configurações (folha do oficial)
  sheetTitle: { color: INK, fontSize: 24, lineHeight: 32, fontFamily: BK, marginBottom: 20 },
  settingsName: { color: INK, fontSize: 18, lineHeight: 28, fontFamily: BK },
  settingsEmail: { color: GRAY, fontSize: 16, lineHeight: 24, fontFamily: SB },
  softField: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: FIELD,
    borderRadius: 22, paddingHorizontal: 20, minHeight: 56,
  },
  settingsSegmentItem: { flex: 1, borderRadius: 999, minHeight: 48, backgroundColor: FIELD_DARK, alignItems: 'center', justifyContent: 'center' },
  settingsSegmentItemActive: { backgroundColor: INK },
  errorBox: { backgroundColor: '#fef2f2', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, marginTop: 16 },
  errorText: { color: '#b91c1c', fontSize: 14, lineHeight: 20, fontFamily: B },
  successBox: { backgroundColor: '#eef5e9', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, marginTop: 16 },
  successText: { color: '#3f6212', fontSize: 14, lineHeight: 20, fontFamily: B },
  // bloqueio de hoje / feito hoje
  todayBtnDone: {
    backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 999, minHeight: 48,
    paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: 6,
  },
  todayBtnDoneText: { color: 'rgba(255,255,255,0.7)', fontSize: 15, fontFamily: XB },
  todayLockNote: { flexDirection: 'row', gap: 6, marginTop: 12, alignItems: 'flex-start' },
  todayLockNoteText: { flex: 1, color: 'rgba(255,255,255,0.5)', fontSize: 13, lineHeight: 18, fontFamily: SB },
  doneBadge: {
    position: 'absolute', top: 12, right: 12, zIndex: 1, backgroundColor: INK,
    borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
    flexDirection: 'row', alignItems: 'center', gap: 4,
  },
  doneBadgeText: { color: '#fff', fontSize: 11, lineHeight: 14, fontFamily: BK },
  lockBanner: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: FIELD,
    borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12, marginTop: 16,
  },
  lockBannerText: { flex: 1, color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: B },
  // treinos: novo / repetir / histórico / editor
  newWorkoutBtn: {
    backgroundColor: INK, borderRadius: 999, minHeight: 48, paddingHorizontal: 20,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  newWorkoutBtnText: { color: '#fff', fontSize: 16, lineHeight: 24, fontFamily: XB },
  repeatSub: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: SB, marginBottom: 12 },
  repeatCard: {
    backgroundColor: INK, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 16,
    marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  repeatCardTitle: { color: '#fff', fontSize: 18, lineHeight: 24, fontFamily: BK },
  repeatCardSub: { color: 'rgba(255,255,255,0.5)', fontSize: 14, lineHeight: 20, fontFamily: SB, marginTop: 2 },
  repeatBtnDark: {
    backgroundColor: '#fff', borderRadius: 999, minHeight: 44, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  repeatBtnLight: {
    backgroundColor: '#fff', borderRadius: 999, minHeight: 44, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  repeatBtnDoneDark: { backgroundColor: 'rgba(255,255,255,0.15)' },
  repeatBtnDoneLight: { opacity: 0.6 },
  repeatBtnTextDark: { color: INK, fontSize: 15, fontFamily: XB },
  repeatBtnTextLight: { color: INK, fontSize: 15, fontFamily: XB },
  historyExercise: { backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, marginTop: 8 },
  historyExerciseName: { color: INK, fontSize: 16, lineHeight: 24, fontFamily: BK },
  editWorkoutBtn: {
    backgroundColor: INK, borderRadius: 999, minHeight: 44,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  editWorkoutBtnText: { color: '#fff', fontSize: 15, fontFamily: XB },
  trashBtn: {
    width: 48, height: 44, borderRadius: 999, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  deleteConfirmText: { color: '#b91c1c', fontSize: 14, lineHeight: 20, fontFamily: B },
  deleteConfirmBtn: {
    backgroundColor: '#dc2626', borderRadius: 999, minHeight: 44, paddingHorizontal: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  deleteConfirmBtnText: { color: '#fff', fontSize: 15, fontFamily: XB },
  deleteCancelBtn: {
    backgroundColor: '#fff', borderRadius: 999, minHeight: 44, paddingHorizontal: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  deleteCancelBtnText: { color: INK, fontSize: 15, fontFamily: XB },
  copyNotice: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: '#eef5e9',
    borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 20,
  },
  copyNoticeText: { flex: 1, color: '#3f6212', fontSize: 14, lineHeight: 20, fontFamily: B },
  categoryList: { backgroundColor: FIELD, borderRadius: 22, padding: 6, marginTop: 8 },
  categoryOption: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12,
  },
  categoryOptionActive: { backgroundColor: '#fff' },
  categoryOptionText: { color: INK, fontSize: 16, lineHeight: 24, fontFamily: XB },
  exerciseBox: { backgroundColor: FIELD, borderRadius: 28, padding: 16, marginTop: 16 },
  whiteField: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 18, paddingHorizontal: 16, minHeight: 52,
  },
  whiteFieldSmall: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 16, paddingHorizontal: 12, minHeight: 46,
  },
  exerciseNameInput: { outlineWidth: 0, minWidth: 0, paddingVertical: 12, fontSize: 16, lineHeight: 24, fontFamily: XB, color: INK },
  circleTrash: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  circleX: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  setHeader: { flexDirection: 'row', gap: 12, marginTop: 16 },
  setHeaderText: { fontSize: 12, lineHeight: 16, fontFamily: B, color: GRAY, letterSpacing: 0.5, textTransform: 'uppercase' },
  setNumber: { width: 52, textAlign: 'center', color: GRAY, fontSize: 16, lineHeight: 24, fontFamily: BK },
  setInput: { outlineWidth: 0, minWidth: 0, paddingVertical: 10, fontSize: 16, lineHeight: 24, fontFamily: XB, color: INK, textAlign: 'center' },
  addSetBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
  addSetText: { color: INK, fontSize: 16, lineHeight: 24, fontFamily: XB },
  minutesLabel: { color: INK, fontSize: 16, lineHeight: 24, fontFamily: XB },
  minutesInput: { outlineWidth: 0, minWidth: 0, paddingVertical: 12, fontSize: 18, lineHeight: 28, fontFamily: XB, color: INK, textAlign: 'center' },
  // refeições: bloqueio / concluir
  todayPillBtn: {
    backgroundColor: FIELD, borderRadius: 999, minHeight: 44, paddingHorizontal: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  todayPillBtnText: { color: INK, fontSize: 15, fontFamily: XB },
  totalDayDate: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: B },
  foodTrash: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  concludeBtn: {
    borderWidth: 2, borderColor: INK, borderRadius: 999, minHeight: 48,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, marginTop: 12, paddingHorizontal: 16,
  },
  concludeBtnText: { color: INK, fontSize: 16, lineHeight: 24, fontFamily: XB, textAlign: 'center' },
  concludeSheetBtn: {
    borderWidth: 2, borderColor: INK, borderRadius: 999, minHeight: 56,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, marginTop: 20, paddingHorizontal: 24,
  },
  concludeSheetBtnText: { color: INK, fontSize: 18, lineHeight: 28, fontFamily: XB },
  lockedMealBtn: {
    backgroundColor: FIELD_DARK, borderRadius: 999, minHeight: 56, marginTop: 24,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  lockedMealBtnText: { color: GRAY, fontSize: 18, lineHeight: 28, fontFamily: XB },
  lockNote: { color: GRAY, fontSize: 12, lineHeight: 18, fontFamily: SB, textAlign: 'center', marginTop: 12 },
  // gasto até o momento / meta de kcal / objetivo
  todayCompleteHint: { color: 'rgba(255,255,255,0.5)', fontSize: 14, lineHeight: 20, fontFamily: SB, marginTop: 4 },
  todayMacrosLabel: {
    color: 'rgba(255,255,255,0.4)', fontSize: 12, lineHeight: 16, fontFamily: B,
    letterSpacing: 0.5, textTransform: 'uppercase', marginTop: 16,
  },
  totalLabel: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: BK, letterSpacing: 0.5, textTransform: 'uppercase' },
  totalValue: { color: INK, fontSize: 24, lineHeight: 32, fontFamily: BK, marginTop: 2 },
  totalValueDim: { color: GRAY, fontSize: 16, lineHeight: 24, fontFamily: B },
  remainingLabel: { color: '#4d7c0f', fontSize: 12, lineHeight: 16, fontFamily: BK, letterSpacing: 0.5, textTransform: 'uppercase' },
  remainingValue: { color: '#4d7c0f', fontSize: 18, lineHeight: 24, fontFamily: BK },
  overValue: { color: '#c2410c', fontSize: 18, lineHeight: 24, fontFamily: BK },
  overLabel: { color: '#c2410c', fontSize: 12, lineHeight: 16, fontFamily: BK, letterSpacing: 0.5, textTransform: 'uppercase' },
  goalTrack: { height: 12, borderRadius: 999, backgroundColor: FIELD_DARK, overflow: 'hidden', marginTop: 12 },
  goalFill: { height: 12, borderRadius: 999 },
  goalMetaText: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: B, marginTop: 8 },
  workoutBurnRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  workoutBurnText: { flex: 1, color: '#4d7c0f', fontSize: 14, lineHeight: 20, fontFamily: BK },
  noWorkoutBurnText: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: B, marginTop: 12 },
  estimateText: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: SB, marginTop: 16 },
  goalRow: { flexDirection: 'row', gap: 8 },
  goalItem: {
    flex: 1, borderRadius: 999, minHeight: 48, paddingHorizontal: 4,
    backgroundColor: FIELD, alignItems: 'center', justifyContent: 'center',
  },
  goalItemActive: { backgroundColor: INK },
  goalText: { color: GRAY, fontFamily: XB, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  goalHint: { color: GRAY, fontSize: 14, lineHeight: 20, fontFamily: SB, marginTop: 10 },
});
