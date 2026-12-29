import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock, ChevronRight, Eye, EyeOff, User } from "lucide-react";
import Logo from "../images/logo.png";
import { Turnstile } from "@marsidev/react-turnstile";
import { useAuth } from "../contexts/authContext";
import { useToast } from "../contexts/ToastContext";

interface UserProps {
  name: string;
  email: string;
  password: string;
  confirmPassword: string
}

const RegisterPage = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [token, setToken] = useState<string>('')
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyNoticeAcknowledged, setPrivacyNoticeAcknowledged] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const { Register, User: authUser, Loading: authLoading } = useAuth()
  const { showToast } = useToast();
  const [formData, setFormData] = useState<UserProps>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const navigate = useNavigate()

  useEffect(() => {
    if (!authLoading && authUser) {
      navigate('/dashboard', { replace: true });
    }
  }, [authUser, authLoading, navigate]);

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!token) {
      showToast("Por favor, conclua a verificação do Cloudflare.", "warning");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      showToast("As senhas não coincidem!", "error");
      return;
    }

    if (!termsAccepted || !privacyNoticeAcknowledged) {
      showToast("Aceite os Termos e confirme a leitura da Política de Privacidade.", "warning");
      return;
    }

    try {
      await Register(formData.name, formData.email, formData.password, token, {
        termsAccepted,
        privacyNoticeAcknowledged,
        marketingConsent,
      });

      navigate("/dashboard");
    } catch (error: any) {
      console.error("Erro no cadastro:", error);
      const msg = error?.response?.data?.message || "Erro no cadastro. Tente novamente.";
      showToast(msg, "error");
    }
  };


  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  return (
    <div className="min-h-screen bg-[#050510] text-white flex items-center justify-center p-6 relative overflow-hidden">

      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -left-50 -top-50 w-150 h-150 bg-purple-600/20 rounded-full blur-[120px]"></div>
        <div className="absolute -right-50 -bottom-50 w-150 h-150 bg-blue-600/20 rounded-full blur-[120px]"></div>
      </div>

      <div className="w-full max-w-120 relative z-10 animate-in fade-in zoom-in duration-500 my-8">

        <div className="flex flex-col items-center mb-10">
          <Link to="/">
            <img
              src={Logo}
              alt="Daryan Logo"
              className="h-12 mb-4 hover:scale-105 transition-transform"
            />
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">
            Criar nova conta
          </h1>
          <p className="text-gray-400 mt-2">
            Comece sua jornada financeira com Daryan
          </p>
        </div>

        <div className="relative group">
          <div className="absolute -inset-1 bg-linear-to-r from-purple-600/50 to-blue-600/50 rounded-3xl blur opacity-25 group-hover:opacity-40 transition duration-1000"></div>

          <div className="relative bg-[#0a0a14]/80 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">

            <div className="grid grid-cols-2 gap-4 mb-8">
              <button className="flex items-center justify-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 py-3 rounded-2xl transition-all hover:scale-[1.02] active:scale-[0.98]">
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

              <button className="flex items-center justify-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 py-3 rounded-2xl transition-all hover:scale-[1.02] active:scale-[0.98]">
                <svg
                  className="w-5 h-5 text-[#1877F2]"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
                <span className="text-sm font-medium">Facebook</span>
              </button>
            </div>

            <div className="relative mb-8">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/5"></div>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[#0a0a14] px-2 text-gray-500">
                  Ou preencha com seus dados
                </span>
              </div>
            </div>

            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-400 ml-1">
                  Nome Completo
                </label>
                <div className="relative group/input">
                  <User className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within/input:text-purple-400 transition-colors" />
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="João Silva"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl py-3.5 pl-12 pr-4 outline-none focus:border-purple-500/50 focus:bg-white/8 transition-all placeholder:text-gray-600"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-400 ml-1">
                  Email
                </label>
                <div className="relative group/input">
                  <Mail className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within/input:text-purple-400 transition-colors" />
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="exemplo@email.com"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl py-3.5 pl-12 pr-4 outline-none focus:border-purple-500/50 focus:bg-white/8 transition-all placeholder:text-gray-600"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-400 ml-1">
                    Senha
                  </label>
                  <div className="relative group/input">
                    <Lock className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within/input:text-purple-400 transition-colors" />
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="••••••••"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl py-3.5 pl-12 pr-4 outline-none focus:border-purple-500/50 focus:bg-white/8 transition-all placeholder:text-gray-600"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-400 ml-1">
                    Confirmar Senha
                  </label>
                  <div className="relative group/input">
                    <Lock className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within/input:text-purple-400 transition-colors" />
                    <input
                      type={showPassword ? "text" : "password"}
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      placeholder="••••••••"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl py-3.5 pl-12 pr-4 outline-none focus:border-purple-500/50 focus:bg-white/8 transition-all placeholder:text-gray-600"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 ml-1">
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-xs text-gray-500 hover:text-white transition-colors flex items-center gap-1"
                >
                  {showPassword ? (
                    <>
                      <EyeOff className="w-4 h-4" /> Ocultar senhas
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4" /> Mostrar senhas
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-gray-300">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(event) => setTermsAccepted(event.target.checked)}
                    className="mt-1 accent-purple-500"
                    required
                  />
                  <span>
                    Li e concordo com os{" "}
                    <Link to="/terms" className="text-purple-300 underline">Termos de Serviço</Link>.
                  </span>
                </label>
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={privacyNoticeAcknowledged}
                    onChange={(event) => setPrivacyNoticeAcknowledged(event.target.checked)}
                    className="mt-1 accent-purple-500"
                    required
                  />
                  <span>
                    Confirmo que li a{" "}
                    <Link to="/privacy" className="text-purple-300 underline">Política de Privacidade</Link>.
                    Esse registro não substitui a base legal aplicável a cada tratamento.
                  </span>
                </label>
                <label className="flex items-start gap-3 text-gray-400">
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(event) => setMarketingConsent(event.target.checked)}
                    className="mt-1 accent-purple-500"
                  />
                  <span>Quero receber comunicações promocionais por e-mail. Posso cancelar essa autorização depois.</span>
                </label>
              </div>

              <div className="flex items-center justify-center mt-2">
                <Turnstile
                  siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY}
                  onSuccess={(token: string) => {
                    console.log("Sucess", token)
                    setToken(token)
                  }}
                  onExpire={() => setToken('')}
                />
              </div>

              <button
                type="submit"
                className="w-full bg-linear-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 py-4 rounded-2xl font-bold text-base shadow-lg shadow-purple-600/20 hover:shadow-purple-600/40 transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 group mt-4"
              >
                Criar Conta Grátis
                <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
            </form>

            <div className="mt-8 text-center">
              <p className="text-sm text-gray-400">
                Já tem uma conta?{" "}
                <Link
                  to="/login"
                  className="text-purple-400 font-semibold hover:text-purple-300 transition-colors"
                >
                  Faça login
                </Link>
              </p>
            </div>
          </div>
        </div>

      </div>

      <div className="absolute top-1/2 -translate-y-1/2 -right-24 w-96 h-96 bg-purple-600/10 rounded-full blur-[100px] pointer-events-none"></div>
      <div className="absolute top-1/2 -translate-y-1/2 -left-24 w-96 h-96 bg-blue-600/10 rounded-full blur-[100px] pointer-events-none"></div>
    </div>
  );
};

export default RegisterPage;
