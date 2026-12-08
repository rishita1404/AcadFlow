/**
 * Grouped form section with heading, optional description, and vertical spacing.
 * Pair with Input (label above input) for consistent forms.
 */
export function FormSection({ title, description, children, divider = true, style }) {
  return (
    <fieldset
      style={{
        border: 'none',
        margin: 0,
        padding: 0,
        paddingBottom: divider ? 'var(--space-6)' : 0,
        marginBottom: 'var(--space-6)',
        borderBottom: divider ? '1px solid var(--border)' : 'none',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-4)',
        ...style,
      }}
    >
      {title && (
        <legend
          style={{
            fontFamily: 'var(--font-serif)',
            fontSize: 16,
            fontWeight: 600,
            color: 'var(--ink-900)',
            padding: 0,
            marginBottom: 2,
          }}
        >
          {title}
        </legend>
      )}
      {description && (
        <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>{description}</p>
      )}
      {children}
    </fieldset>
  );
}

/**
 * Label-above-input wrapper for selects, textareas, and custom controls.
 */
export function FormField({ label, htmlFor, error, hint, required, children, style }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, ...style }}>
      {label && (
        <label
          htmlFor={htmlFor}
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--text)',
            fontFamily: 'var(--font-sans)',
          }}
        >
          {label}
          {required && <span style={{ color: 'var(--crit-fg)', marginLeft: 3 }} aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {error && (
        <span role="alert" style={{ fontSize: 12, color: 'var(--crit-fg)', fontFamily: 'var(--font-sans)' }}>
          {error}
        </span>
      )}
      {!error && hint && (
        <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-sans)' }}>
          {hint}
        </span>
      )}
    </div>
  );
}

export default FormSection;
