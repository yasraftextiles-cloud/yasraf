import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import AccountForm from './AccountForm';

export default function RegisterPage({ 
  onNavigateLogin, 
  onRegisterSuccess, 
  onBackToStore,
  redirectTarget = null 
}) {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName) {
      setErrorMsg('Please enter your full name.');
      return;
    }

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (!trimmedPhone || trimmedPhone.replace(/\D/g, '').length < 7) {
      setErrorMsg('Please enter a valid contact phone number (at least 7 digits).');
      return;
    }

    if (!password || password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setIsLoading(true);

    try {
      const result = await signUp({
        email: trimmedEmail,
        password,
        fullName: trimmedName,
        phone: trimmedPhone,
      });

      if (result.needsEmailConfirmation) {
        setNeedsConfirmation(true);
      } else if (onRegisterSuccess) {
        onRegisterSuccess(redirectTarget);
      }
    } catch (err) {
      console.warn('[RegisterPage] Sign up error:', err.message);
      setErrorMsg(err.message || 'Unable to complete registration. Please verify your details.');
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
      register
      confirmed={needsConfirmation}
      fullName={fullName}
      setFullName={setFullName}
      phone={phone}
      setPhone={setPhone}
      onSwitch={onNavigateLogin}
    />
  );
}
