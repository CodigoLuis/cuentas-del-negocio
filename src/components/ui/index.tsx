import { useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const COLORS = {
  primary: '#1B4F72',
  primaryDark: '#133A54',
  primaryLight: '#2E86C1',
  secondary: '#27AE60',
  secondaryDark: '#1E8449',
  accent: '#F39C12',
  danger: '#E74C3C',
  dangerDark: '#B03A2E',
  bg: '#F4F6F9',
  card: '#FFFFFF',
  subtle: '#EDF1F5',
  text: '#1A2433',
  textSecondary: '#5A6878',
  textMuted: '#8A96A6',
  border: '#E3E8EF',
  successBg: '#E8F6EE',
  warningBg: '#FEF5E7',
  dangerBg: '#FDEDEB',
  infoBg: '#EAF2F8',
} as const;

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'outline' | 'ghost';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: string;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

/** Botón principal de la aplicación. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  style,
  compact,
}: ButtonProps) {
  const isOutline = variant === 'outline';
  const isGhost = variant === 'ghost';
  const background =
    isOutline || isGhost
      ? 'transparent'
      : variant === 'primary'
        ? COLORS.primary
        : variant === 'secondary'
          ? COLORS.secondary
          : COLORS.danger;
  const textColor = isOutline || isGhost ? COLORS.primary : '#FFFFFF';
  const ejecutando = useRef(false);

  /**
   * Bloquea un segundo toque mientras la acción anterior sigue en curso.
   * El estado `loading` llega al siguiente render; este ref cubre el intervalo
   * en el que un doble toque podría disparar dos guardados.
   */
  const manejarPress = () => {
    if (disabled || loading || ejecutando.current) return;
    ejecutando.current = true;

    try {
      const resultado = onPress() as unknown;
      if (resultado && typeof (resultado as Promise<unknown>).finally === 'function') {
        (resultado as Promise<unknown>).finally(() => {
          ejecutando.current = false;
        });
      } else {
        ejecutando.current = false;
      }
    } catch (error) {
      ejecutando.current = false;
      throw error;
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      style={[
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: disabled ? '#A0AAB5' : background },
        isOutline && styles.buttonOutline,
        style,
      ]}
      onPress={manejarPress}
      disabled={disabled || loading}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            compact && styles.buttonTextCompact,
            { color: disabled ? '#F4F6F9' : textColor },
          ]}
        >
          {icon ? `${icon} ` : ''}
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** Tarjeta blanca con borde y sombra suave. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Fila título/subtítulo con un valor a la derecha. */
export function ListRow({
  title,
  subtitle,
  rightText,
  rightTone = 'primary',
  onPress,
}: {
  title: string;
  subtitle?: string;
  rightText?: ReactNode;
  rightTone?: 'primary' | 'success' | 'danger' | 'muted';
  onPress?: () => void;
}) {
  const rightColor =
    rightTone === 'success'
      ? COLORS.secondary
      : rightTone === 'danger'
        ? COLORS.danger
        : rightTone === 'muted'
          ? COLORS.textMuted
          : COLORS.primary;

  const content = (
    <View style={styles.listRow}>
      <View style={styles.listRowText}>
        <Text style={styles.listTitle}>{title}</Text>
        {subtitle ? <Text style={styles.listSubtitle}>{subtitle}</Text> : null}
      </View>
      {rightText ? (
        <Text style={[styles.listRight, { color: rightColor }]}>{rightText}</Text>
      ) : null}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string | null;
  hint?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

/** Campo de texto con etiqueta, ayuda y error. */
export function Input({ label, error, hint, containerStyle, ...props }: InputProps) {
  return (
    <View style={[styles.inputContainer, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={COLORS.textMuted}
        style={[
          styles.input,
          error ? styles.inputError : null,
          props.multiline ? styles.inputMultiline : null,
        ]}
        {...props}
      />
      {error ? <Text style={styles.inputErrorText}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.inputHint}>{hint}</Text> : null}
    </View>
  );
}

export interface SelectOption<T extends string | number = string> {
  label: string;
  value: T;
  icon?: string;
  /** Texto secundario: cédula, teléfono, categoría, etc. */
  description?: string;
  disabled?: boolean;
}

interface SelectProps<T extends string | number> {
  label?: string;
  value?: T | null;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string | null;
  hint?: string;
  disabled?: boolean;
  searchable?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Selector desplegable con modal. Evita los chips de selección en formularios
 * y funciona igual en Android, iOS y web sin dependencias adicionales.
 */
export function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Seleccionar…',
  error,
  hint,
  disabled,
  searchable,
  actionLabel,
  onAction,
  containerStyle,
}: SelectProps<T>) {
  const [visible, setVisible] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const insets = useSafeAreaInsets();
  const seleccionada = options.find((option) => option.value === value);
  const opcionesFiltradas = busqueda.trim()
    ? options.filter((option) => {
        const consulta = busqueda.trim().toLowerCase();
        return (
          option.label.toLowerCase().includes(consulta) ||
          (option.description ? option.description.toLowerCase().includes(consulta) : false)
        );
      })
    : options;

  function cerrar() {
    setVisible(false);
    setBusqueda('');
  }

  return (
    <View style={[styles.inputContainer, containerStyle]}>
      {label ? (
        <View style={styles.selectLabelRow}>
          <Text style={styles.label}>{label}</Text>
          {actionLabel && onAction ? (
            <Pressable onPress={onAction} accessibilityRole="button">
              <Text style={styles.sectionAction}>{actionLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${seleccionada?.label ?? placeholder}` : undefined}
        onPress={() => !disabled && setVisible(true)}
        disabled={disabled}
        style={[
          styles.selectTrigger,
          error ? styles.inputError : null,
          disabled ? styles.selectTriggerDisabled : null,
        ]}
      >
        <View style={styles.selectValueWrap}>
          <Text
            style={[styles.selectValue, !seleccionada ? styles.selectPlaceholder : null]}
            numberOfLines={1}
          >
            {seleccionada
              ? `${seleccionada.icon ? `${seleccionada.icon} ` : ''}${seleccionada.label}`
              : placeholder}
          </Text>
          {seleccionada?.description ? (
            <Text style={styles.selectValueDescription} numberOfLines={1}>
              {seleccionada.description}
            </Text>
          ) : null}
        </View>
        <Text style={styles.selectChevron}>▾</Text>
      </Pressable>
      {error ? <Text style={styles.inputErrorText}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.inputHint}>{hint}</Text> : null}

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={cerrar}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          style={styles.selectOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={cerrar} />
          <View style={[styles.selectSheet, { paddingBottom: Math.max(18, insets.bottom + 12) }]}>
            <View style={styles.selectSheetHeader}>
              <Text style={styles.selectSheetTitle}>{label ?? 'Seleccionar'}</Text>
              <Pressable onPress={cerrar} accessibilityRole="button" accessibilityLabel="Cerrar">
                <Text style={styles.selectClose}>✕</Text>
              </Pressable>
            </View>
            {searchable ? (
              <TextInput
                value={busqueda}
                onChangeText={setBusqueda}
                placeholder="Buscar…"
                placeholderTextColor={COLORS.textMuted}
                style={styles.selectSearch}
                autoCapitalize="none"
              />
            ) : null}
            <ScrollView
              style={styles.selectList}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {opcionesFiltradas.length === 0 ? (
                <Text style={styles.selectEmpty}>No hay opciones disponibles.</Text>
              ) : (
                opcionesFiltradas.map((option) => {
                  const activa = option.value === value;
                  return (
                    <Pressable
                      key={String(option.value)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        option.description ? `${option.label}. ${option.description}` : option.label
                      }
                      accessibilityState={{ selected: activa, disabled: option.disabled }}
                      onPress={() => {
                        if (option.disabled) return;
                        cerrar();
                        onChange(option.value);
                      }}
                      disabled={option.disabled}
                      style={[
                        styles.selectOption,
                        activa ? styles.selectOptionActive : null,
                        option.disabled ? styles.selectOptionDisabled : null,
                      ]}
                    >
                      <View style={styles.selectOptionTextWrap}>
                        <Text
                          style={[
                            styles.selectOptionText,
                            activa ? styles.selectOptionTextActive : null,
                          ]}
                        >
                          {option.icon ? `${option.icon} ` : ''}
                          {option.label}
                        </Text>
                        {option.description ? (
                          <Text style={styles.selectOptionDescription}>{option.description}</Text>
                        ) : null}
                      </View>
                      {activa ? <Text style={styles.selectCheck}>✓</Text> : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

interface ChipProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: string;
  tone?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}

/** Chip seleccionable para filtros y listas horizontales. */
export function Chip({ label, active, onPress, icon, tone = 'primary', disabled }: ChipProps) {
  const activeColor =
    tone === 'secondary' ? COLORS.secondary : tone === 'danger' ? COLORS.danger : COLORS.primary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.chip,
        active && { backgroundColor: activeColor, borderColor: activeColor },
        disabled && styles.chipDisabled,
      ]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>
        {icon ? `${icon} ` : ''}
        {label}
      </Text>
    </Pressable>
  );
}

type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const BADGE_STYLES: Record<BadgeTone, { bg: string; color: string }> = {
  success: { bg: COLORS.successBg, color: COLORS.secondaryDark },
  warning: { bg: COLORS.warningBg, color: '#B9770E' },
  danger: { bg: COLORS.dangerBg, color: COLORS.dangerDark },
  info: { bg: COLORS.infoBg, color: COLORS.primary },
  neutral: { bg: COLORS.subtle, color: COLORS.textSecondary },
};

/** Etiqueta de estado. */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const palette = BADGE_STYLES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.color }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

/** Título de sección con acción opcional. */
export function SectionTitle({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Estado vacío con llamada a la acción. */
export function EmptyState({
  icon = '📋',
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: string;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyIcon}>{icon}</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant="outline"
          compact
          style={{ marginTop: 12 }}
        />
      ) : null}
    </View>
  );
}

/** Botón de retroceso para headers. */
export function BackButton({ onPress }: { onPress?: () => void }) {
  const router = useRouter();
  const volver =
    onPress ?? (() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/dashboard')));

  return (
    <Pressable onPress={volver} style={styles.backButton} accessibilityLabel="Volver">
      <Text style={styles.backButtonText}>‹</Text>
    </Pressable>
  );
}

/** Separador horizontal. */
export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, style]} />;
}

/** Tarjeta de bolsillo con saldo. */
export function PocketCard({
  icon,
  label,
  amount,
  detail,
  onPress,
  highlight,
}: {
  icon: string;
  label: string;
  amount: ReactNode;
  detail?: ReactNode;
  onPress?: () => void;
  highlight?: boolean;
}) {
  const content = (
    <View style={[styles.pocketCard, highlight && styles.pocketCardHighlight]}>
      <Text style={styles.pocketIcon}>{icon}</Text>
      <Text style={[styles.pocketLabel, highlight && styles.pocketLabelHighlight]}>{label}</Text>
      <Text style={[styles.pocketAmount, highlight && styles.pocketAmountHighlight]}>{amount}</Text>
      {detail ? (
        <Text style={[styles.pocketDetail, highlight && styles.pocketDetailHighlight]}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={styles.pocketPressable}>
      {content}
    </Pressable>
  );
}

/** Fila de dato clave/valor. */
export function KeyValueRow({
  label,
  value,
  valueTone = 'default',
}: {
  label: string;
  value: ReactNode;
  valueTone?: 'default' | 'success' | 'danger' | 'muted';
}) {
  const color =
    valueTone === 'success'
      ? COLORS.secondary
      : valueTone === 'danger'
        ? COLORS.danger
        : valueTone === 'muted'
          ? COLORS.textMuted
          : COLORS.text;

  return (
    <View style={styles.keyValueRow}>
      <Text style={styles.keyValueLabel}>{label}</Text>
      <Text style={[styles.keyValueValue, { color }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  buttonCompact: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    minHeight: 36,
  },
  buttonOutline: {
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  buttonTextCompact: {
    fontSize: 13,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#142846',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  listRowText: {
    flex: 1,
  },
  listTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  listSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  listRight: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
  },
  pressed: {
    opacity: 0.7,
  },
  inputContainer: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },
  input: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: COLORS.text,
  },
  inputError: {
    borderColor: COLORS.danger,
  },
  inputMultiline: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  inputErrorText: {
    fontSize: 12,
    color: COLORS.danger,
    marginTop: 4,
  },
  inputHint: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  selectLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    gap: 12,
  },
  selectTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
  },
  selectTriggerDisabled: {
    opacity: 0.55,
  },
  selectValue: {
    fontSize: 16,
    color: COLORS.text,
  },
  selectValueWrap: {
    flex: 1,
    gap: 1,
  },
  selectValueDescription: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  selectPlaceholder: {
    color: COLORS.textMuted,
  },
  selectChevron: {
    fontSize: 14,
    color: COLORS.textMuted,
  },
  selectOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 20, 35, 0.45)',
    justifyContent: 'flex-end',
  },
  selectSheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 28,
    maxHeight: '75%',
  },
  selectSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 12,
  },
  selectSheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    flex: 1,
  },
  selectClose: {
    fontSize: 18,
    color: COLORS.textSecondary,
    padding: 4,
  },
  selectSearch: {
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.text,
    marginBottom: 8,
  },
  selectList: {
    maxHeight: 360,
    flexShrink: 1,
  },
  selectOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  selectOptionActive: {
    backgroundColor: COLORS.infoBg,
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderBottomColor: 'transparent',
  },
  selectOptionDisabled: {
    opacity: 0.45,
  },
  selectOptionText: {
    fontSize: 15,
    color: COLORS.text,
  },
  selectOptionTextWrap: {
    flex: 1,
    gap: 1,
  },
  selectOptionDescription: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  selectOptionTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  selectCheck: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primary,
  },
  selectEmpty: {
    paddingVertical: 18,
    fontSize: 14,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    marginBottom: 8,
  },
  chipDisabled: {
    opacity: 0.45,
  },
  chipText: {
    color: COLORS.textSecondary,
    fontWeight: '600',
    fontSize: 13,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    marginTop: 18,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryLight,
  },
  emptyState: {
    alignItems: 'center',
    padding: 28,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
  },
  emptyIcon: {
    fontSize: 34,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  emptyMessage: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  backButton: {
    marginLeft: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '700',
    marginTop: -2,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 12,
  },
  pocketPressable: {
    flex: 1,
  },
  pocketCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    minWidth: 100,
  },
  pocketCardHighlight: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  pocketIcon: {
    fontSize: 20,
    marginBottom: 6,
  },
  pocketLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  pocketLabelHighlight: {
    color: '#B9D7EA',
  },
  pocketAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 4,
  },
  pocketAmountHighlight: {
    color: '#FFFFFF',
  },
  pocketDetail: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 3,
  },
  pocketDetailHighlight: {
    color: '#B9D7EA',
  },
  keyValueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    gap: 12,
  },
  keyValueLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
    flex: 1,
  },
  keyValueValue: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
  },
});
