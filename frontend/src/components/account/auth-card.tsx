// Unified login and sign-up card with spring height and directional step transitions (UC-03, UC-04).
'use client';

import { Check, Circle } from 'lucide-react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type Transition,
  type Variants,
} from 'motion/react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { Button } from '@/components/arc/button/button';
import { Checkbox } from '@/components/arc/checkbox/checkbox';
import { Input } from '@/components/arc/input/input';
import { motionTokens } from '@/components/arc/motion-tokens';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { notifyAuthChanged, useAuth, type CurrentUserProfile } from '@/components/providers/auth-provider';
import { ApiError, apiFetch } from '@/lib/api-client';
import { AuthMessage, EMAIL_PATTERN, RegisterMessage, passwordRules } from '@/lib/auth-messages';
import { afterLoginPath, safeNextPath } from '@/lib/auth-redirect';
import styles from './auth-card.module.css';
import { PasswordField } from './password-field';

export type AuthMode = 'login' | 'register';

export interface AuthCardProps {
  initialMode: AuthMode;
}

type StepCustom = { direction: number; reduce: boolean };
type LoginField = 'email' | 'password';
type RegisterField = 'fullName' | 'email' | 'password' | 'confirmPassword' | 'acceptTerms';
type RegisterValues = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
};

interface LoginFormError {
  code: string;
  message: string;
}

const REGISTER_FIELDS: RegisterField[] = ['fullName', 'email', 'password', 'confirmPassword', 'acceptTerms'];
const INVALID_CREDENTIALS = 'ERR-UC04-01';
const EMAIL_TAKEN = 'ERR-UC03-01';
const SYSTEM_ERROR_MESSAGE = 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.';
const SYSTEM_ERROR: LoginFormError = { code: 'ERR-SYS-04', message: SYSTEM_ERROR_MESSAGE };

const FIELD_BY_CODE: Record<string, RegisterField> = {
  'ERR-UC03-01': 'email',
  'ERR-UC03-02': 'password',
  'ERR-UC03-03': 'confirmPassword',
  'ERR-UC03-05': 'acceptTerms',
};

const TITLES: Record<AuthMode, string> = {
  login: 'Đăng nhập · vCraft Phú Vinh',
  register: 'Tạo tài khoản · vCraft Phú Vinh',
};

const EASE_ENTER: [number, number, number, number] = [...motionTokens.ease.enter];
const EASE_STANDARD: [number, number, number, number] = [...motionTokens.ease.standard];

/**
 * Steps cross over sideways; going back returns from the opposite side. The old step fades out before the
 * new one fades in, so the two never overlap and text stays readable. No blur: it softens text mid-switch.
 */
const STEP_EXIT_S = 0.1;

const stepMotion: Variants = {
  enter: ({ direction, reduce }: StepCustom) => (reduce ? { opacity: 0 } : { opacity: 0, x: direction * 24 }),
  center: ({ reduce }: StepCustom) => ({
    opacity: 1,
    x: 0,
    transition: reduce
      ? { duration: motionTokens.duration.instant }
      : {
          x: motionTokens.spring.smooth,
          opacity: { duration: motionTokens.duration.standard, ease: EASE_ENTER, delay: STEP_EXIT_S },
        },
  }),
  exit: ({ direction, reduce }: StepCustom) =>
    reduce
      ? { opacity: 0, transition: { duration: 0 } }
      : {
          opacity: 0,
          x: direction * -16,
          // A short tween, so the invisible old step leaves the DOM with its fade instead of on a spring tail.
          transition: { duration: STEP_EXIT_S, ease: EASE_STANDARD },
        },
};

const swap = (reduce: boolean) => ({
  initial: reduce ? { opacity: 0 } : { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: reduce
    ? { opacity: 0, transition: { duration: 0 } }
    : { opacity: 0, y: -4, transition: { duration: motionTokens.duration.fast } },
  transition: (reduce
    ? { duration: motionTokens.duration.instant }
    : { duration: motionTokens.duration.standard, ease: EASE_ENTER }) as Transition,
});

function rowTransition(reduce: boolean): Transition {
  return reduce
    ? { duration: 0 }
    : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast } };
}

function modeFromPath(pathname: string | null, fallback: AuthMode): AuthMode {
  if (pathname?.endsWith('/register')) return 'register';
  if (pathname?.endsWith('/login')) return 'login';
  return fallback;
}

function modeHref(mode: AuthMode, next: string | null): string {
  const base = mode === 'register' ? '/register' : '/login';
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}

function validateLogin(email: string, password: string): Partial<Record<LoginField, string>> {
  return {
    email: email.trim() ? undefined : 'Vui lòng nhập email.',
    password: password ? undefined : 'Vui lòng nhập mật khẩu.',
  };
}

function validateRegister(v: RegisterValues): Partial<Record<RegisterField, string>> {
  const errors: Partial<Record<RegisterField, string>> = {};
  if (!v.fullName.trim()) errors.fullName = RegisterMessage.invalidName;
  if (!EMAIL_PATTERN.test(v.email.trim())) errors.email = RegisterMessage.invalidEmail;
  if (!passwordRules(v.password).every((rule) => rule.met)) errors.password = RegisterMessage.weakPassword;
  if (!v.confirmPassword || v.confirmPassword !== v.password) errors.confirmPassword = RegisterMessage.passwordMismatch;
  if (!v.acceptTerms) errors.acceptTerms = RegisterMessage.termsNotAccepted;
  return errors;
}

function fieldFromDetails(err: ApiError): RegisterField | undefined {
  const field = err.details?.field;
  return field === 'fullName' || field === 'email' ? field : undefined;
}

/** Springs height only while the mode changes; stays auto otherwise so field messages open without lag. */
function useStepHeight(step: AuthMode, reduce: boolean) {
  const track = useRef<HTMLDivElement>(null);
  const height = useMotionValue<number | 'auto'>('auto');
  const measured = useRef(0);
  const gliding = useRef(false);
  const lastStep = useRef(step);

  const glide = useCallback(
    (to: number) => {
      gliding.current = true;
      animate(height, to, {
        ...motionTokens.spring.smooth,
        restDelta: 0.5,
        onComplete: () => {
          gliding.current = false;
          height.jump('auto');
        },
      });
    },
    [height],
  );

  useEffect(() => {
    const node = track.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    measured.current = node.offsetHeight;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      measured.current = entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight;
      if (gliding.current) glide(measured.current);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [glide]);

  useLayoutEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    const current = height.get();
    const from = typeof current === 'number' ? current : measured.current;
    const to = track.current?.offsetHeight ?? 0;
    if (reduce || !from || !to) {
      gliding.current = false;
      height.jump('auto');
      return;
    }
    if (current === 'auto') height.jump(from);
    glide(to);
  }, [step, reduce, height, glide]);

  return { track, height };
}

export function AuthCard({ initialMode }: AuthCardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get('next'));
  const { user, loading, refresh } = useAuth();
  const { toast } = useToastStack();
  const [submitting, setSubmitting] = useState(false);
  const redirected = useRef(false);

  // Local state flips on the click itself; the pathname only catches up (and drives back/forward).
  const pathMode = modeFromPath(pathname, initialMode);
  const [prevPathMode, setPrevPathMode] = useState<AuthMode>(pathMode);
  const [mode, setMode] = useState<AuthMode>(pathMode);
  if (pathMode !== prevPathMode) {
    setPrevPathMode(pathMode);
    setMode(pathMode);
  }

  // Sync document title across pushState switches and browser back/forward.
  useEffect(() => {
    document.title = TITLES[mode];
  }, [mode]);

  // UC-03 Alt-06 / UC-04 Alt-11: an already signed-in visitor goes straight on.
  useEffect(() => {
    if (loading || !user || submitting || redirected.current) return;
    redirected.current = true;
    toast({ type: 'info', title: AuthMessage.alreadySignedIn });
    router.replace(afterLoginPath(user, next));
  }, [loading, user, submitting, next, router, toast]);

  if ((loading || user) && !submitting) {
    return <div className={mode === 'login' ? styles.loginPlaceholder : styles.registerPlaceholder} />;
  }

  return (
    <AuthCardBody
      mode={mode}
      setMode={setMode}
      next={next}
      submitting={submitting}
      setSubmitting={setSubmitting}
      refresh={refresh}
    />
  );
}

interface AuthCardBodyProps {
  mode: AuthMode;
  setMode: (mode: AuthMode) => void;
  next: string | null;
  submitting: boolean;
  setSubmitting: (busy: boolean) => void;
  refresh: () => Promise<unknown>;
}

function AuthCardBody({ mode, setMode, next, submitting, setSubmitting, refresh }: AuthCardBodyProps) {
  const reduce = !!useReducedMotion();
  const { track, height } = useStepHeight(mode, reduce);
  const custom: StepCustom = { direction: mode === 'register' ? 1 : -1, reduce };

  function handleSwitch(event: MouseEvent<HTMLAnchorElement>, target: AuthMode) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    if (target === mode || submitting) return;
    setMode(target);
    document.title = TITLES[target];
    // The URL update makes Next re-render the route tree; keep that off the animation's first frame.
    const href = modeHref(target, next);
    requestAnimationFrame(() => window.history.pushState(null, '', href));
  }

  return (
    <section className={styles.block}>
      <motion.div className={styles.viewport} style={{ height }}>
        <div ref={track} className={styles.track}>
          <AnimatePresence mode="popLayout" initial={false} custom={custom}>
            {mode === 'login' ? (
              <motion.div
                key="login"
                className={styles.step}
                custom={custom}
                variants={stepMotion}
                initial="enter"
                animate="center"
                exit="exit"
              >
                <LoginStep
                  next={next}
                  reduce={reduce}
                  submitting={submitting}
                  setSubmitting={setSubmitting}
                  refresh={refresh}
                  onSwitch={handleSwitch}
                />
              </motion.div>
            ) : (
              <motion.div
                key="register"
                className={styles.step}
                custom={custom}
                variants={stepMotion}
                initial="enter"
                animate="center"
                exit="exit"
              >
                <RegisterStep
                  next={next}
                  reduce={reduce}
                  submitting={submitting}
                  setSubmitting={setSubmitting}
                  refresh={refresh}
                  onSwitch={handleSwitch}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </section>
  );
}

interface StepProps {
  next: string | null;
  reduce: boolean;
  submitting: boolean;
  setSubmitting: (busy: boolean) => void;
  refresh: () => Promise<unknown>;
  onSwitch: (event: MouseEvent<HTMLAnchorElement>, target: AuthMode) => void;
}

function LoginStep({ next, reduce, submitting, setSubmitting, refresh, onSwitch }: StepProps) {
  const router = useRouter();
  const { toast } = useToastStack();
  const formErrorId = useId();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<Partial<Record<LoginField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<LoginFormError | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const errors = validateLogin(email, password);
  const visibleError = (field: LoginField) => (submitted || touched[field] ? errors[field] : undefined);
  // ERR-UC04-01 marks both inputs without revealing which one failed (BR-4).
  const credentialsInvalid = formError?.code === INVALID_CREDENTIALS;

  function onEdit(field: LoginField, value: string) {
    if (field === 'email') setEmail(value);
    else setPassword(value);
    if (formError) setFormError(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    setFormError(null);
    if (errors.email) {
      emailRef.current?.focus();
      return;
    }
    if (errors.password) {
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const profile = await apiFetch<CurrentUserProfile>('/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      notifyAuthChanged();
      await refresh();
      toast({ type: 'success', title: AuthMessage.welcome(profile.fullName) });
      const target = afterLoginPath(profile, next);
      if (target.startsWith('http')) window.location.assign(target);
      else router.replace(target);
    } catch (err) {
      setFormError(err instanceof ApiError ? { code: err.code, message: err.message } : SYSTEM_ERROR);
      setPassword('');
      setTouched({});
      setSubmitted(false);
      setSubmitting(false);
      passwordRef.current?.focus();
    }
  }

  const registerHref = modeHref('register', next);

  return (
    <>
      <div className={styles.heading}>
        <h1>Đăng nhập</h1>
        <p>Chào mừng bạn quay lại vCraft.</p>
      </div>

      <form noValidate onSubmit={onSubmit} className={styles.form}>
        <Input
          ref={emailRef}
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          maxLength={100}
          value={email}
          onChange={(e) => onEdit('email', e.target.value)}
          onBlur={() => {
            if (email) setTouched((prev) => ({ ...prev, email: true }));
          }}
          error={visibleError('email')}
          aria-invalid={credentialsInvalid ? true : undefined}
          aria-describedby={formError ? formErrorId : undefined}
        />

        <PasswordField
          ref={passwordRef}
          label="Mật khẩu"
          name="password"
          autoComplete="current-password"
          maxLength={64}
          value={password}
          onChange={(e) => onEdit('password', e.target.value)}
          onBlur={() => {
            if (password) setTouched((prev) => ({ ...prev, password: true }));
          }}
          error={visibleError('password')}
          aria-invalid={credentialsInvalid ? true : undefined}
          aria-describedby={formError ? formErrorId : undefined}
        />

        <div className={styles.actions}>
          <AnimatePresence initial={false}>
            {formError && (
              <motion.div
                key="error"
                className={styles.row}
                initial={reduce ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={rowTransition(reduce)}
              >
                <p id={formErrorId} className={styles.submitError} role="alert">
                  {formError.message}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
          <Button type="submit" size="lg" loading={submitting} className={styles.cta}>
            Đăng nhập
          </Button>
        </div>
      </form>

      <p className={styles.switchPrompt}>
        Chưa có tài khoản?{' '}
        <a href={registerHref} onClick={(e) => onSwitch(e, 'register')} className={styles.link}>
          Đăng ký
        </a>
      </p>
      {process.env.NODE_ENV !== 'production' && (
        <p className={styles.devNote}>
          Dev: <Link href="/dev/login" className={styles.devLink}>đăng nhập nhanh bằng tài khoản mẫu</Link>
        </p>
      )}
    </>
  );
}

function RegisterStep({ next, reduce, submitting, setSubmitting, refresh, onSwitch }: StepProps) {
  const router = useRouter();
  const { toast } = useToastStack();
  const passwordFeedbackId = useId();
  const termsId = useId();
  const termsLabelId = useId();
  const termsErrorId = useId();
  const formErrorId = useId();

  const [values, setValues] = useState<RegisterValues>({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });
  const [touched, setTouched] = useState<Partial<Record<RegisterField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<RegisterField, string>>>({});
  const [emailTaken, setEmailTaken] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const refs = useRef<Partial<Record<RegisterField, HTMLElement | null>>>({});

  const errors = validateRegister(values);
  const visibleError = (field: RegisterField) =>
    serverErrors[field] ?? (submitted || touched[field] ? errors[field] : undefined);

  function change<F extends RegisterField>(field: F, value: RegisterValues[F]) {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (serverErrors[field]) setServerErrors((prev) => ({ ...prev, [field]: undefined }));
    if (field === 'email') setEmailTaken(false);
    if (formError) setFormError(null);
  }

  function markOnBlur(field: Exclude<RegisterField, 'acceptTerms'>) {
    if (values[field]) setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSubmitted(true);
    const invalid = REGISTER_FIELDS.filter((field) => errors[field]);
    if (invalid.length > 0) {
      refs.current[invalid[0]]?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const profile = await apiFetch<CurrentUserProfile>('/auth/register', {
        method: 'POST',
        body: { ...values, fullName: values.fullName.trim(), email: values.email.trim() },
      });
      notifyAuthChanged();
      await refresh();
      toast({ type: 'success', title: AuthMessage.welcomeNew(profile.fullName) });
      const target = afterLoginPath(profile, next);
      if (target.startsWith('http')) window.location.assign(target);
      else router.replace(target);
    } catch (err) {
      setValues((prev) => ({ ...prev, password: '', confirmPassword: '' }));
      setTouched({});
      setSubmitted(false);
      const field = err instanceof ApiError ? (FIELD_BY_CODE[err.code] ?? fieldFromDetails(err)) : undefined;
      if (err instanceof ApiError && field) {
        setServerErrors({ [field]: err.message });
        setEmailTaken(err.code === EMAIL_TAKEN);
        refs.current[field]?.focus();
      } else {
        setFormError(err instanceof ApiError ? err.message : SYSTEM_ERROR_MESSAGE);
      }
      setSubmitting(false);
    }
  }

  const loginHref = modeHref('login', next);
  const passwordError = visibleError('password');
  const termsError = visibleError('acceptTerms');
  const rules = passwordRules(values.password);

  return (
    <>
      <div className={styles.heading}>
        <h1>Tạo tài khoản</h1>
        <p>Mua đồ mây tre đan tận xưởng Phú Vinh.</p>
      </div>

      <form noValidate onSubmit={onSubmit} className={styles.form}>
        <Input
          ref={(node) => {
            refs.current.fullName = node;
          }}
          label="Họ tên"
          name="fullName"
          autoComplete="name"
          maxLength={100}
          value={values.fullName}
          onChange={(e) => change('fullName', e.target.value)}
          onBlur={() => markOnBlur('fullName')}
          error={visibleError('fullName')}
        />

        <div>
          <Input
            ref={(node) => {
              refs.current.email = node;
            }}
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            maxLength={100}
            value={values.email}
            onChange={(e) => change('email', e.target.value)}
            onBlur={() => markOnBlur('email')}
            error={visibleError('email')}
          />
          <AnimatePresence initial={false}>
            {emailTaken && (
              <motion.div
                key="email-taken"
                className={styles.row}
                initial={reduce ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={rowTransition(reduce)}
              >
                <a href={loginHref} onClick={(e) => onSwitch(e, 'login')} className={styles.inlineLink}>
                  Đăng nhập bằng email này
                </a>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className={styles.passwordGroup}>
          <PasswordField
            ref={(node) => {
              refs.current.password = node;
            }}
            label="Mật khẩu"
            name="password"
            autoComplete="new-password"
            maxLength={64}
            value={values.password}
            onChange={(e) => change('password', e.target.value)}
            onBlur={() => markOnBlur('password')}
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={passwordFeedbackId}
          />
          <div className={styles.feedback}>
            <div
              id={passwordFeedbackId}
              className={styles.feedbackText}
              data-error={passwordError ? '' : undefined}
              role={passwordError ? 'alert' : undefined}
            >
              <AnimatePresence mode="wait" initial={false}>
                {passwordError ? (
                  <motion.span key={passwordError} className={styles.feedbackSwap} {...swap(reduce)}>
                    {passwordError}
                  </motion.span>
                ) : (
                  <motion.span
                    key="rules"
                    className={styles.feedbackSwap}
                    aria-label="Yêu cầu mật khẩu"
                    {...swap(reduce)}
                  >
                    <span className={styles.rules}>
                      {rules.map((rule) => {
                        const Icon = rule.met ? Check : Circle;
                        return (
                          <span key={rule.label} className={styles.rule} data-met={rule.met ? '' : undefined}>
                            <Icon
                              size={rule.met ? 14 : 8}
                              strokeWidth={rule.met ? 2.25 : 3}
                              aria-hidden="true"
                            />
                            {rule.label}
                            <span className={styles.srOnly}>{rule.met ? ' (đạt)' : ' (chưa đạt)'}</span>
                          </span>
                        );
                      })}
                    </span>
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        <PasswordField
          ref={(node) => {
            refs.current.confirmPassword = node;
          }}
          label="Nhập lại mật khẩu"
          name="confirmPassword"
          autoComplete="new-password"
          maxLength={64}
          value={values.confirmPassword}
          onChange={(e) => change('confirmPassword', e.target.value)}
          onBlur={() => markOnBlur('confirmPassword')}
          error={visibleError('confirmPassword')}
        />

        <div>
          <div className={styles.termsRow}>
            <Checkbox
              id={termsId}
              className={styles.terms}
              ref={(node) => {
                refs.current.acceptTerms = node;
              }}
              checked={values.acceptTerms}
              onCheckedChange={(checked) => {
                const nextChecked = checked === true;
                change('acceptTerms', nextChecked);
                if (!nextChecked) setTouched((prev) => ({ ...prev, acceptTerms: true }));
              }}
              aria-invalid={termsError ? true : undefined}
              aria-describedby={termsError ? termsErrorId : undefined}
              aria-labelledby={termsLabelId}
            />
            <label id={termsLabelId} htmlFor={termsId} className={styles.termsLabel}>
              Tôi đồng ý với{' '}
              <Link href="/terms" target="_blank" className={styles.link}>
                Điều khoản sử dụng
              </Link>
            </label>
          </div>
          <AnimatePresence initial={false}>
            {termsError && (
              <motion.div
                key="terms-error"
                className={styles.row}
                initial={reduce ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={rowTransition(reduce)}
              >
                <p id={termsErrorId} className={styles.termsError} role="alert">
                  {termsError}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className={styles.actions}>
          <AnimatePresence initial={false}>
            {formError && (
              <motion.div
                key="error"
                className={styles.row}
                initial={reduce ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={rowTransition(reduce)}
              >
                <p id={formErrorId} className={styles.submitError} role="alert">
                  {formError}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
          <Button type="submit" size="lg" loading={submitting} className={styles.cta}>
            Tạo tài khoản
          </Button>
        </div>
      </form>

      <p className={styles.switchPrompt}>
        Đã có tài khoản?{' '}
        <a href={loginHref} onClick={(e) => onSwitch(e, 'login')} className={styles.link}>
          Đăng nhập
        </a>
      </p>
    </>
  );
}
