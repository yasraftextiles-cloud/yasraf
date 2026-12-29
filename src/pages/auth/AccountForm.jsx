import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, LockKeyhole, Mail, MailCheck, Phone, UserRound } from 'lucide-react';
import './AccountForm.css';

export default function AccountForm({
  register, checkout, confirmed, busy, error, onSubmit, onBack, onSwitch, onForgot,
  fullName, setFullName, email, setEmail, phone, setPhone, password, setPassword
}) {
  const [visible, setVisible] = useState(false);
  const action = register ? 'Create account' : 'Sign in';
  const fields = [
    ...(register ? [['name', 'Full name', UserRound, 'text', 'Ayesha Khan', fullName, setFullName]] : []),
    ['email', 'Email', Mail, 'email', 'you@example.com', email, setEmail],
    ...(register ? [['tel', 'Phone', Phone, 'tel', '0300 1234567', phone, setPhone]] : []),
    [register ? 'new-password' : 'current-password', 'Password', LockKeyhole, visible ? 'text' : 'password',
      register ? 'At least 6 characters' : 'Enter your password', password, setPassword]
  ];
  return (
    <div className="ya-wrap">
      <section className="ya-box" aria-labelledby="ya-title">
        <button type="button" className="ya-back" onClick={onBack}><ArrowLeft size={15}/> Back to store</button>
        {confirmed ? (
          <div role="status">
            <MailCheck className="mx-auto" size={32}/>
            <h1 id="ya-title">Check your email</h1>
            <p>Open the link sent to <strong>{email}</strong> to confirm your account. Check your spam folder if it hasn’t arrived.</p>
            <button className="ya-action" onClick={onSwitch}>Continue to sign in <ArrowRight size={18}/></button>
          </div>
        ) : (
          <>
            <h1 id="ya-title">{register ? 'Create your account' : 'Welcome back'}</h1>
            <p>{register ? 'Save your favourites and track your orders.' : checkout ? 'Sign in to continue to checkout.' : 'Sign in to your Yasraf account.'}</p>
            <form onSubmit={onSubmit}>
              {fields.map(([id, label, Icon, type, hint, value, update]) => (
                <div key={id}>
                  <div className="ya-label">
                    <label htmlFor={id}>{label}</label>
                    {!register && id === 'current-password' && <button type="button" onClick={onForgot}>Forgot password?</button>}
                  </div>
                  <div className="ya-control">
                    <Icon size={18} strokeWidth={1.6} aria-hidden="true"/>
                    <input id={id} name={id} type={type} autoComplete={id} placeholder={hint}
                      minLength={id === 'new-password' ? 6 : undefined}
                      required value={value} onChange={e => update(e.target.value)}/>
                    {id.endsWith('password') && (
                      <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>
                        {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {error && <p role="alert">{error}</p>}
              <button type="submit" className="ya-action" disabled={busy}>
                {busy ? <Loader2 className="animate-spin" size={18}/> : null}{action}{!busy && <ArrowRight size={17}/>}
              </button>
            </form>
            <div className="ya-switch">
              {register ? 'Already have an account?' : 'New to Yasraf?'}{' '}
              <button type="button" onClick={onSwitch}>{register ? 'Sign in' : 'Create account'}</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
