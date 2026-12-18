export default function Splash() {
  return (
    <div className="splash-brand" role="status" aria-label="Carregando">
      <img src={`${import.meta.env.BASE_URL}logo-splash.png`} alt="Minalba Brasil" width="300" />
      <div className="spinner spinner-light" />
    </div>
  );
}
