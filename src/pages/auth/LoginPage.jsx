import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import AccountForm from './AccountForm';

export default function LoginPage({ 
  onNavigateRegister, 
  onNavigateForgotPassword, 
  onLoginSuccess, 
  onBackToStore,
  redirectTarget = null 
}) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const data = await signIn({ email: email.trim(), password });
      if (onLoginSuccess) {
        onLoginSuccess(redirectTarget, data?.user);
      }
    } catch (err) {
      console.warn('[LoginPage] Sign in failed:', err?.message);
      const rawMsg = err?.message || '';
      let friendlyMsg = 'Invalid email or password. Please verify your credentials and try again.';

      if (rawMsg.toLowerCase().includes('invalid login credentials')) {
        friendlyMsg = 'Invalid email or password. Please verify your credentials and try again.';
      } else if (rawMsg.toLowerCase().includes('email not confirmed')) {
        friendlyMsg = 'Your email address has not been confirmed. Please check your inbox for the confirmation link.';
      } else if (rawMsg.toLowerCase().includes('rate limit') || rawMsg.toLowerCase().includes('too many requests')) {
        friendlyMsg = 'Too many sign-in attempts. Please wait a few moments before trying again.';
      } else if (rawMsg.toLowerCase().includes('network') || rawMsg.toLowerCase().includes('failed to fetch')) {
        friendlyMsg = 'Unable to connect to the authentication service. Please check your internet connection.';
      } else if (rawMsg) {
        friendlyMsg = rawMsg;
      }

      setErrorMsg(friendlyMsg);
    } finally {
      setIsLoading(false);
    }
  };
  return (
    <AccountForm
      onBack={onBackToStore}
      onSubmit={handleSubmit}
      busy={isLoading}
      error={errorMsg}
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      checkout={redirectTarget === 'checkout'}
      onForgot={onNavigateForgotPassword}
      onSwitch={onNavigateRegister}
    />
  );
}
