import React, { useState } from 'react';

export default function Login({ onSwitchToRegister }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('http://localhost:5000/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (res.ok) {
        alert('Login Successful! Welcome back, ' + data.user.full_name);
      } else {
        alert(data.error || 'Invalid email or password!');
      }
    } catch (err) {
      alert('Server connection failed!');
    }
  };

  return (
    <div className="register-card">
      <div className="logo-area">
        🌿 <h2>eMindCare</h2>
        <p>Welcome back! Please login to your account.</p>
      </div>

      <form onSubmit={handleSubmit} className="form-group">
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
          placeholder="Enter your password" 
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required 
        />

        <button type="submit" className="submit-btn">Login</button>
      </form>

      <p className="switch-text">
        Don't have an account?{' '}
        <span onClick={onSwitchToRegister}>Register here</span>
      </p>
    </div>
  );
}