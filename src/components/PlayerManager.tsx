"use client"

import { useState, useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { usePlayers } from '../hooks/usePlayers';
import { useSelectedPlayers } from '@/hooks/useSelectedPlayers';
import { useLocalTablePawns } from '@/hooks/useTablePawns';
import { SectionTitle } from '@/components/layout/PageTitle';
import { PawnCoaster } from '@/components/pawns/PawnCoaster';
import { Button } from './ui/button';
import { Input, fieldLabel, pageField } from './ui/input';
import { Notice } from './ui/Notice';
import { Spinner } from './ui/Spinner';
import { Pencil, Plus, X } from 'lucide-react';
import { PlayerCustomizer } from '@/components/ui/PlayerCustomizer';
import { Player, getPlayerNameValidationError } from '@/lib/players';
import { nameValidationI18nKey, type NameModerationReason } from '@/lib/name-moderation';
import { reportProfanityIfNeeded } from '@/lib/name-moderation-attempt-client';
import { defaultPawnLook } from '@/lib/pawns/look';
import { getColorFromClass } from '@/lib/playerUtils';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';

interface PlayerManagerProps {
  onPlayersSelected: (selectedPlayers: string[]) => void;
  onStartOnline?: () => void;
  minPlayers?: number;
  hideRemoveButtons?: boolean;
  /**
   * Libellé du bouton de démarrage quand l'appelant sait déjà où il mène
   * (« Jouer à Purple ») ; à défaut, le « Commencer la partie » générique.
   */
  startLabel?: string;
  /** Un mot sous la liste, au-dessus de la barre. */
  children?: ReactNode;
}

const EDGE_BUTTON =
  'pointer-events-auto absolute bottom-0 grid h-9 w-9 place-items-center rounded-full border-2 border-line bg-sheet text-ink transition-colors hover:bg-gold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus after:absolute after:-inset-1.5 after:content-[""]';

/**
 * Séparateurs acceptés entre plusieurs prénoms saisis d'un coup : virgule,
 * point-virgule, retour à la ligne. Pas l'espace — « Jean Pierre » est un
 * seul convive. Le retour à la ligne n'arrive jamais tel quel : un `<input>`
 * mono-ligne l'efface au collage (« Léa⏎Tom » devenait « Léa Tom », UN
 * convive) — il est converti en virgule à la volée dans `handlePaste`.
 */
const NAME_SEPARATORS = /[,;\n]/;

export function PlayerManager({ onPlayersSelected, onStartOnline, minPlayers = 2, hideRemoveButtons = false, startLabel, children }: PlayerManagerProps) {
  const t = useTranslations('players');
  const tCommon = useTranslations('common.nameValidation');
  const { user, refresh, setPlayMode } = useAuth();
  const { players, loading, addPlayers, removePlayer, updatePlayerPreferences } = usePlayers();
  const { looks } = useLocalTablePawns(players);
  const nameId = useId();
  const listId = useId();

  const [newPlayerName, setNewPlayerName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  // La sélection SURVIT aux allers-retours (elle vit en localStorage, partagée
  // avec le hub) : elle repartait de zéro à chaque visite, obligeant le groupe
  // à re-cocher ses six convives plusieurs fois dans la soirée.
  const { selectedIds: selectedPlayerIds, select: selectPlayerIds } = useSelectedPlayers();
  const [customizingPlayer, setCustomizingPlayer] = useState<Player | null>(null);
  const [onlineName, setOnlineName] = useState('');
  const [onlineLoading, setOnlineLoading] = useState(false);
  // Le clavier se refermait entre deux prénoms : après un ajout, le champ est
  // vidé et le bouton « Ajouter » se désactive — le focus (donc le clavier)
  // partait avec lui. On le rend au champ dans le geste de l'utilisateur.
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Les trois champs lus par l'effet sont extraits d'abord : l'effet ne dépend
  // ainsi que de ce qu'il lit vraiment, pas de l'objet `user` entier (qui
  // change d'identité à chaque rafraîchissement de session).
  const userId = user?.id;
  const userOnlineDisplayName = user?.onlineDisplayName;
  const userDisplayName = user?.displayName;
  useEffect(() => {
    if (!userId) return;
    setOnlineName((prev) => prev || userOnlineDisplayName || userDisplayName || '');
  }, [userId, userOnlineDisplayName, userDisplayName]);

  // Contrepartie de la persistance : un joueur supprimé (ici ou sur un autre
  // appareil, la liste étant resynchronisée au retour) laisserait un id
  // fantôme dans la sélection — donc un compteur « 6 joueurs prêts » pour 5
  // cartes cochées. On élague dès que la liste est chargée. Un renommage ne
  // change pas l'id : la sélection y survit sans rien faire.
  useEffect(() => {
    if (loading) return;
    const alive = selectedPlayerIds.filter((id) => players.some((p) => p.id === id));
    if (alive.length !== selectedPlayerIds.length) selectPlayerIds(alive);
  }, [loading, players, selectedPlayerIds, selectPlayerIds]);

  const handleAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    // Plusieurs prénoms en une saisie (« Léa, Tom ; Max ») : la tablée se
    // dicte d'un trait au lieu de six allers-retours clavier. Doublons d'une
    // même saisie ignorés ; chaque prénom passe la validation habituelle.
    const names = Array.from(
      new Set(newPlayerName.split(NAME_SEPARATORS).map((name) => name.trim()).filter(Boolean))
    );
    if (names.length === 0) return;

    const rejected: { name: string; reason: NameModerationReason }[] = [];
    const accepted: string[] = [];
    for (const name of names) {
      const validationError = getPlayerNameValidationError(name);
      if (validationError) {
        void reportProfanityIfNeeded(name, validationError, 'local_player_add');
        rejected.push({ name, reason: validationError });
        continue;
      }
      accepted.push(name);
    }

    // Tout le lot en un geste (une écriture, une poussée cloud), et le hook
    // nous rend les joueurs créés. Fraîchement ajouté = à la table : personne
    // n'inscrit un prénom pour ne pas le faire jouer, et le décocher reste un
    // geste. Avant, chaque ajout réclamait un second toucher sur la carte —
    // six fois par soirée.
    if (accepted.length > 0) {
      const { created } = addPlayers(accepted);
      if (created.length > 0) {
        selectPlayerIds([...selectedPlayerIds, ...created.map((player) => player.id)]);
      }
    }

    if (rejected.length > 0) {
      const { reason } = rejected[0];
      const key = nameValidationI18nKey(reason);
      const messageKey = reason === 'invalid_characters' ? 'invalidCharactersPlayer' : key;
      const message = tCommon(messageKey);
      // Un seul prénom saisi : le message habituel. En lot : on nomme les
      // refusés, qui restent dans le champ prêts à corriger — les acceptés
      // en sortent.
      setNameError(
        names.length === 1
          ? message
          : t('rejectedNames', { names: rejected.map((r) => r.name).join(', '), reason: message })
      );
      setNewPlayerName(rejected.map((r) => r.name).join(', '));
    } else {
      setNameError(null);
      setNewPlayerName('');
    }
    nameInputRef.current?.focus();
  };

  // Liste collée depuis une conversation (un prénom par ligne) : le champ
  // mono-ligne aurait avalé les sauts de ligne — on les remplace par des
  // virgules et on insère nous-mêmes à l'endroit du curseur. Un collage sans
  // saut de ligne suit le chemin natif.
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (!/[\r\n]/.test(text)) return;
    e.preventDefault();
    const input = e.currentTarget;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const joined = text.replace(/[\r\n]+/g, ', ');
    setNewPlayerName(input.value.slice(0, start) + joined + input.value.slice(end));
    if (nameError) setNameError(null);
  };

  const togglePlayerSelection = (playerId: string) => {
    selectPlayerIds(
      selectedPlayerIds.includes(playerId)
        ? selectedPlayerIds.filter((id) => id !== playerId)
        : [...selectedPlayerIds, playerId]
    );
  };

  const handleStartGame = () => {
    if (selectedPlayerIds.length < minPlayers) return;
    onPlayersSelected(selectedPlayerIds);
  };

  const handleSaveOnlineName = async () => {
    const value = onlineName.trim();
    if (!value || !user) return false;
    setOnlineLoading(true);
    try {
      const response = await fetch('/api/auth/online-display-name', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ onlineDisplayName: value }),
      });
      if (!response.ok) return false;
      await refresh();
      return true;
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleStartOnline = async () => {
    if (!user || !onStartOnline) return;
    if (!user.onlineDisplayName) {
      const ok = await handleSaveOnlineName();
      if (!ok) return;
    }
    await setPlayMode('online');
    onStartOnline();
  };

  if (loading) return <Spinner label={t('loading')} />;

  const canStart = selectedPlayerIds.length >= minPlayers;

  return (
    <>
      <div className="space-y-7 pb-36">
        <form onSubmit={handleAddPlayer}>
          <label htmlFor={nameId} className={fieldLabel}>
            {t('addTitle')}
          </label>
          {/* Champ et bouton côte à côte même à 375px : le clavier reste
              ouvert entre deux ajouts (le focus est rendu au champ dans
              `handleAddPlayer`). */}
          <div className="flex items-center gap-2.5">
            <Input
              id={nameId}
              ref={nameInputRef}
              type="text"
              placeholder={t('namesPlaceholder')}
              value={newPlayerName}
              onChange={(e) => {
                setNewPlayerName(e.target.value);
                if (nameError) setNameError(null);
              }}
              onPaste={handlePaste}
              autoComplete="off"
              enterKeyHint="done"
              className={cn(pageField, 'min-w-0 flex-1')}
              aria-invalid={nameError ? true : undefined}
            />
            <Button
              type="submit"
              variant="quiet"
              aria-label={t('addButton')}
              disabled={!newPlayerName.trim()}
              className="h-[58px] w-[58px] shrink-0 rounded-2xl border-[2.5px] p-0"
            >
              <Plus aria-hidden className="h-7 w-7" strokeWidth={3} />
            </Button>
          </div>
          {nameError && (
            <Notice tone="error" role="alert" className="mt-2.5">
              {nameError}
            </Notice>
          )}
        </form>

        <section aria-labelledby={listId}>
          <SectionTitle id={listId} className="mb-3">
            {t('selectTitle')}
          </SectionTitle>
          {players.length === 0 && (
            <p className="text-[17px] font-medium leading-snug">{t('emptyHint', { min: minPlayers })}</p>
          )}
          <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 sm:gap-x-4 md:grid-cols-5 lg:grid-cols-6">
            {players.map((player) => {
              const on = selectedPlayerIds.includes(player.id);
              return (
                <div key={player.id} className="relative min-w-0">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => togglePlayerSelection(player.id)}
                    className="block w-full rounded-3xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
                  >
                    <PawnCoaster
                      look={looks.get(player.id) ?? defaultPawnLook(player.id)}
                      name={player.name}
                      color={getColorFromClass(player.preferences.color)}
                      on={on}
                    />
                    {player.stats.wins > 0 && (
                      <span className="block truncate text-center text-sm font-semibold text-ink/75">
                        {t('wins', { count: player.stats.wins })}
                      </span>
                    )}
                  </button>
                  {/* Posés au bord du sous-verre, crayon à droite, croix à
                      gauche : 36 px visibles, 44 px au doigt, et assez loin l'un de l'autre pour qu'un « personnaliser »
                      raté ne retire pas le joueur. */}
                  <span className="pointer-events-none absolute inset-x-0 top-0 block aspect-square">
                    <button
                      type="button"
                      onClick={() => setCustomizingPlayer(player)}
                      aria-label={t('customizer.title', { name: player.name })}
                      title={t('customize')}
                      className={cn(EDGE_BUTTON, 'right-0')}
                    >
                      <Pencil aria-hidden className="h-4 w-4" strokeWidth={2.6} />
                    </button>
                    {!hideRemoveButtons && (
                      <button
                        type="button"
                        onClick={() => {
                          removePlayer(player.id);
                          selectPlayerIds(selectedPlayerIds.filter((id) => id !== player.id));
                        }}
                        aria-label={t('removePlayer', { name: player.name })}
                        title={t('removePlayer', { name: player.name })}
                        className={cn(EDGE_BUTTON, 'left-0')}
                      >
                        <X aria-hidden className="h-4 w-4" strokeWidth={3} />
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {onStartOnline && user && (
          <Button
            type="button"
            variant="quiet"
            size="gameLg"
            onClick={() => { void handleStartOnline(); }}
            disabled={onlineLoading}
          >
            {t('goOnline')}
          </Button>
        )}

        {children}
      </div>

      <PlayerCustomizer
        player={customizingPlayer}
        open={customizingPlayer !== null}
        onOpenChange={(open) => { if (!open) setCustomizingPlayer(null) }}
        onSave={updatePlayerPreferences}
      />

      <div className="fixed inset-x-0 bottom-0 z-40 border-t-[2.5px] border-line bg-sheet px-4 pb-[calc(0.85rem+env(safe-area-inset-bottom,0px))] pt-3">
        <div className="mx-auto w-full max-w-lg">
          <p aria-live="polite" className="mb-2 text-center text-[15px] font-bold leading-tight">
            {canStart
              ? t('selectionStatus.ready', { count: selectedPlayerIds.length })
              : t('selectionStatus.needMore', { min: minPlayers, current: selectedPlayerIds.length })}
          </p>
          {/* « Jouer à Qui est l'Espion ? » : le libellé se replie au besoin. */}
          <Button
            variant="primary"
            size="page"
            onClick={handleStartGame}
            disabled={!canStart}
            className="h-auto min-h-[4rem] w-full whitespace-normal py-2.5"
          >
            {startLabel ?? t('startGame')}
          </Button>
        </div>
      </div>
    </>
  );
}
