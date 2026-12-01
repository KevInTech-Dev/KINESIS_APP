import { Check, Circle } from "lucide-react";

type PasswordRequirementsProps = {
  id?: string;
  password: string;
};

export default function PasswordRequirements({
  id,
  password,
}: PasswordRequirementsProps) {
  const requirements = [
    { label: "8 caractères minimum", met: password.length >= 8 },
    { label: "Une lettre majuscule", met: /[A-Z]/.test(password) },
    { label: "Une lettre minuscule", met: /[a-z]/.test(password) },
    { label: "Un chiffre", met: /[0-9]/.test(password) },
    { label: "Un caractère spécial", met: /[^A-Za-z0-9]/.test(password) },
  ];

  return (
    <ul
      id={id}
      className="password-requirements"
      aria-label="Critères du mot de passe"
      aria-live="polite"
    >
      {requirements.map(({ label, met }) => (
        <li className={met ? "is-met" : ""} key={label}>
          {met ? (
            <Check aria-hidden="true" />
          ) : (
            <Circle aria-hidden="true" />
          )}
          {label}
        </li>
      ))}
      <li className="password-requirements__note">
        Choisissez aussi un mot de passe qui ne soit pas courant ni basé sur vos
        informations personnelles.
      </li>
    </ul>
  );
}
