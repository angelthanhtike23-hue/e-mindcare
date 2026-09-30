import React, { useState } from 'react';

export default function Register({ onSwitchToLogin }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('http://localhost:5000/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: fullName, email, password }),
      });

      const data = await res.json();
      if (res.ok) {
        alert('Registration Successful! Please login.');
        onSwitchToLogin();
      } else {
        alert(data.error || 'Registration failed!');
      }
    } catch (err) {
      alert('Server connection failed!');
    }
  };

  return (
    <div className="register-card">
      <div className="logo-area">
        🌿 <h2>eMindCare</h2>
        <p>Create your account to get started.</p>
      </div>

      <form onSubmit={handleSubmit} className="form-group">
        <label>Full Name</label>
        <input 
          type="text" 
          placeholder="Enter your full name" 
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required 
        />

        <label>Email Address</label>
        <input 
          type="email" 
          placeholder="Enter your email" 
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required 
        />

        <label>Password</label>
        <input 
          type="password" 
          placeholder="Create a password" 
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required 
        />

        <button type="submit" className="submit-btn">Create Account</button>
      </form>

      <p className="switch-text">
        Already have an account?{' '}
        <span onClick={onSwitchToLogin}>Login here</span>
      </p>
    </div>
  );
}