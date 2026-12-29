import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock, ChevronRight, Eye, EyeOff } from "lucide-react";
import Logo from "../images/logo.png";
import { signInWithPopup, } from "firebase/auth";
import { Turnstile } from "@marsidev/react-turnstile";

import {
  auth,
  googleProvider,
  facebookProvider,
  gitHubProvider,

} from "../firebase/firebase";
import { useAuth } from "../contexts/authContext";
import { useToast } from "../contexts/ToastContext";
import { api } from "../services/api";

interface User {
  email: string;
  password: string
}

const LoginPage = () => {
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const { Login, ValidateToken, setUser: setAuthUser, User: authUser, Loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const [token, setToken] = useState<string>('')
  const [socialLegalAcknowledged, setSocialLegalAcknowledged] = useState(false);
  const [user, setUser] = useState<User>({
    email: "",
    password: ""
  });

  useEffect(() => {
    if (!authLoading && authUser) {
      navigate('/dashboard', { replace: true });
    }
  }, [authUser, authLoading, navigate]);

  const HandleLogin = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();

    if (!token) {
      showToast("Por favor, conclua a verificação do Cloudflare.", "warning");
      return;
    }

    try {
      await Login(user.email, user.password, token);
      navigate('/dashboard');
    } catch (error: any) {
      console.error("Erro ao fazer login:", error);
      const msg = error?.response?.data?.message || "Erro ao realizar login. Verifique suas credenciais.";
      showToast(msg, "error");
    }
  };

  const handleLoginFacebook = async () => {
    try {
      const provider = facebookProvider;
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const idToken = await user.getIdToken();

      const response = await api.post('/auth/facebook', {
        token: idToken,
        termsAccepted: socialLegalAcknowledged,
        privacyNoticeAcknowledged: socialLegalAcknowledged,
        marketingConsent: false,
      });
      const appToken = response.data.token;

      if (appToken) {
        localStorage.setItem("token", appToken);
        api.defaults.headers.common['Authorization'] = `Bearer ${appToken}`;
      }

      if (response.data.user) {
        setAuthUser(response.data.user);
      } else {
        await ValidateToken();
      }

      navigate("/dashboard");
      return response.data;
    } catch (error: any) {
      console.error("Erro detalhado:", error);
      showToast(error?.response?.data?.message || "Não foi possível entrar com Facebook.", "error");
    }
  };

  const handleLoginGoogle = async () => {
    try {
      const provider = googleProvider;
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const idToken = await user.getIdToken();

      const response = await api.post('/auth/google', {
        token: idToken,
        termsAccepted: socialLegalAcknowledged,
        privacyNoticeAcknowledged: socialLegalAcknowledged,
        marketingConsent: false,
      });
      const appToken = response.data.token;

      if (appToken) {
        localStorage.setItem("token", appToken);
        api.defaults.headers.common['Authorization'] = `Bearer ${appToken}`;
      }

      if (response.data.user) {
        setAuthUser(response.data.user);
      } else {
        await ValidateToken();
      }

      navigate("/dashboard");
      return response.data;
    } catch (error: any) {
      console.log("Autenticação com google não realizada", error);
      showToast(error?.response?.data?.message || "Não foi possível entrar com Google.", "error");
      throw error;
    }
  };

  const handleLoginGithub = async () => {
    try {
      const provider = gitHubProvider;
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const idToken = await user.getIdToken();

      const response = await api.post("/auth/github", {
        token: idToken,
        termsAccepted: socialLegalAcknowledged,
        privacyNoticeAcknowledged: socialLegalAcknowledged,
        marketingConsent: false,
      });
      const appToken = response.data.token;

      if (appToken) {
        localStorage.setItem("token", appToken);
        api.defaults.headers.common['Authorization'] = `Bearer ${appToken}`;
      }

      if (response.data.user) {
        setAuthUser(response.data.user);
      } else {
        await ValidateToken();
      }

      navigate("/dashboard");
      return response.data;
    } catch (error: any) {
      console.log("Autenticação com o github não realizada", error);
      showToast(error?.response?.data?.message || "Não foi possível entrar com GitHub.", "error");
    }
  };

  return (
    <div className="min-h-screen bg-[#050510] text-white flex items-center justify-center p-6 relative overflow-hidden">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -left-50 -top-50 w-150 h-150 bg-purple-600/20 rounded-full blur-[120px]"></div>
        <div className="absolute -right-50 -bottom-50 w-150 h-150 bg-blue-600/20 rounded-full blur-[120px]"></div>
      </div>

      <div className="w-full max-w-110 relative z-10 animate-in fade-in zoom-in duration-500">
        <div className="flex flex-col items-center mb-10">
          <Link to="/">
            <img
              src={Logo}
              alt="Daryan Logo"
              className="h-12 mb-4 hover:scale-105 transition-transform"
            />
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">
            Bem-vindo de volta
          </h1>
          <p className="text-gray-400 mt-2">
            Acesse sua conta para gerenciar suas finanças
          </p>
        </div>

        <div className="relative group">
          <div className="absolute -inset-1 bg-linear-to-r from-purple-600/50 to-blue-600/50 rounded-3xl blur opacity-25 group-hover:opacity-40 transition duration-1000"></div>

          <div className="relative bg-[#0a0a14]/80 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">
            <div className="grid grid-cols-3 gap-4 mb-8">
              <button
                onClick={handleLoginGoogle}
                className="flex items-center justify-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 py-3 rounded-2xl transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span className="text-sm font-medium">Google</span>
              </button>

              <button
                onClick={handleLoginFacebook}
                className="flex items-center justify-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 py-3 rounded-2xl transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <svg
                  className="w-5 h-5 text-[#1877F2]"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
                <span className="text-sm font-medium">Facebook</span>
              </button>

              <button
                onClick={handleLoginGithub}
                className="flex items-center justify-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 py-3 rounded-2xl transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <svg
                  className="w-5 h-5"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
                </svg>
                <span className="text-sm font-medium">GitHub</span>
              </button>
            </div>

            <label className="flex items-start gap-3 mb-6 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs text-gray-400">
              <input
                type="checkbox"
                checked={socialLegalAcknowledged}
                onChange={(event) => setSocialLegalAcknowledged(event.target.checked)}
                className="mt-0.5 accent-purple-500"
              />
              <span>
                Se esta for sua primeira entrada, li e concordo com os{" "}
                <Link to="/terms" className="text-purple-300 underline">Termos</Link>
                {" "}e confirmo a leitura da{" "}
                <Link to="/privacy" className="text-purple-300 underline">Política de Privacidade</Link>.
              </span>
            </label>

            <div className="relative mb-8">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/5"></div>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[#0a0a14] px-2 text-gray-500">
                  Ou continue com email
                </span>
              </div>
            </div>

            <form className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-400 ml-1">
                  Email
                </label>
                <div className="relative group/input">
                  <Mail className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within/input:text-purple-400 transition-colors" />
                  <input
                    type="email"
                    value={user.email}
                    onChange={(e) => setUser({ ...user, email: e.target.value })}
                    placeholder="exemplo@email.com"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl py-3.5 pl-12 pr-4 outline-none focus:border-purple-500/50 focus:bg-white/8 transition-all placeholder:text-gray-600"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center ml-1">
                  <label className="text-sm font-medium text-gray-400">
                    Senha
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs text-purple-400 hover:text-purple-300 transition-colors"
                  >
                    Esqueceu a senha?
                  </Link>
                </div>
                <div className="relative group/input">
                  <Lock className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within/input:text-purple-400 transition-colors" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={user.password}
                    onChange={(e) => setUser({ ...user, password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl py-3.5 pl-12 pr-12 outline-none focus:border-purple-500/50 focus:bg-white/8 transition-all placeholder:text-gray-600"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5" />
                    ) : (
                      <Eye className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                onClick={HandleLogin}
                className="w-full bg-linear-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 py-4 rounded-2xl font-bold text-base shadow-lg shadow-purple-600/20 hover:shadow-purple-600/40 transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 group mt-2"
              >
                Entrar na Conta
                <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
            </form>

            <div className="flex items-center justify-center mt-5">
              <Turnstile
                siteKey= {import.meta.env.VITE_TURNSTILE_SITE_KEY}
                onSuccess={(token: string) => {
                  console.log("Sucess", token)
                  setToken(token)
                }}
                onExpire={() => setToken('')}
              />
            </div>

            <div className="mt-8 text-center">
              <p className="text-sm text-gray-400">
                Não tem uma conta?{" "}
                <Link
                  to="/signup"
                  className="text-purple-400 font-semibold hover:text-purple-300 transition-colors"
                >
                  Cadastre-se grátis
                </Link>
              </p>
            </div>
          </div>
        </div>



        <p className="text-center text-gray-600 text-xs mt-10">
          Ao entrar, você concorda com nossos <br />
          <Link to="/terms" className="underline hover:text-gray-400">
            Termos de Serviço
          </Link>{" "}
          e{" "}
          <Link to="/privacy" className="underline hover:text-gray-400">
            Política de Privacidade
          </Link>
          .
        </p>
      </div>

      <div className="absolute top-1/2 -translate-y-1/2 -right-24 w-96 h-96 bg-purple-600/10 rounded-full blur-[100px] pointer-events-none"></div>
      <div className="absolute top-1/2 -translate-y-1/2 -left-24 w-96 h-96 bg-blue-600/10 rounded-full blur-[100px] pointer-events-none"></div>
    </div>
  );
};

export default LoginPage;