import type { Strings } from '../types';
import type { capture as en } from '../en/capture';

export const capture: Strings<typeof en> = {
  'capture.checks.label.wholeBody': "Corpo inteiro no quadro",
  'capture.checks.label.sideOn': "Filme de lado",
  'capture.checks.label.light': "Boa luz",
  'capture.checks.hint.wholeBody': "Os pés estão cortados. Afaste o celular ou incline-o para baixo.",
  'capture.checks.hint.sideOn': "Gire o celular para filmar de lado, não de frente.",
  'capture.checks.hint.light': "Está escuro demais para ver a barra. Fique de frente para uma luz ou chegue mais perto de uma.",
  'capture.hud.stopRecording': "Parar gravação",
  'capture.hud.record': "Gravar",
  'capture.viewfinder.fps': "{fps} fps",
  'capture.viewfinder.close': "Fechar",
  'capture.viewfinder.tooLongTitle': "Mais de 30 segundos",
  'capture.viewfinder.tooLongBody': "Vídeos longos demoram mais. Pare aqui; dá para cortar na próxima tela.",
  'capture.viewfinder.getSet': "Prepare-se",
  'capture.viewfinder.liftWhenReady': "Vai quando estiver pronto",
  'capture.viewfinder.stopAfterLast': "toque em parar quando terminar",
  'capture.viewfinder.import': "Importar",
  'capture.viewfinder.freeA11y': "{used} de {total} vídeos grátis usados",
  'capture.viewfinder.storageTitle': "O armazenamento está quase cheio",
  'capture.viewfinder.storageBody': "Restam cerca de {seconds} segundos de vídeo a {fps} fps. O Catchline mantém suas análises; os vídeos originais podem ser apagados.",
  'capture.viewfinder.deleteOriginals': { one: "Apagar {count} vídeo original, manter as análises", other: "Apagar {count} vídeos originais, manter as análises" },
  'capture.viewfinder.recordAnyway': "Gravar mesmo assim",
  'capture.import.cancel': "Cancelar",
  'capture.import.title': "Importar",
  'capture.import.emptyTitle': "Nenhum vídeo escolhido",
  'capture.import.emptyBody': "Escolha qualquer levantamento ou clipe de ginástica com o corpo inteiro no quadro.",
  'capture.import.pick': "Escolher um vídeo",
  'capture.import.record': "Gravar em vez disso",
  'capture.import.failedTitle': "Não foi possível abrir esse vídeo",
  'capture.import.failedBody': "Tente de novo ou escolha um vídeo salvo neste celular.",
  'capture.mark.title': "Ajustar anilha",
  'capture.mark.back': "Voltar",
  'capture.mark.help': "Circule a anilha mais próxima da câmera. Assim o rastreamento sabe qual anilha seguir e a trajetória sai mais precisa.",
  'capture.mark.step1': "Pressione no centro da anilha",
  'capture.mark.step2': "Arraste até a borda",
  'capture.mark.coachDrag': "Arraste até a borda da anilha",
  'capture.mark.coachTap': "Arraste, não toque",
  'capture.mark.redo': "Ajustado. Arraste de novo para mudar.",
  'capture.mark.track': "Rastrear de novo",
  'capture.mark.found': "Encontramos a anilha aqui. Arraste o círculo para mover ou a borda para mudar o tamanho.",
  'capture.mark.cancel': "Cancelar",
  'capture.mark.check': "O círculo está na sua anilha? Arraste para mover ou arraste a borda para mudar o tamanho.",
  'capture.mark.go': "Rastrear",
  'capture.mark.skip': "Meu levantamento não tem barra",
  'capture.mark.checkTitle': "Confira a anilha",
  'capture.mark.finding': "Procurando a anilha",
  'capture.mark.stage': "O quadro em que a anilha foi encontrada. Arraste o círculo para mover ou a borda para mudar o tamanho.",
  'capture.trim.title': "Cortar",
  'capture.trim.cancel': "Cancelar",
  // REVIEW
  'capture.trim.help': "Toque no vídeo para reproduzir ou pausar, arraste a linha branca até um quadro. Arraste as bordas para cortar ou o meio para mover. ‹ e › andam um décimo de segundo.",
  // REVIEW
  'capture.trim.window': "Área de corte. Arraste para mover.",
  // REVIEW
  'capture.trim.startLabel': "Início do corte",
  // REVIEW
  'capture.trim.endLabel': "Fim do corte",
  // REVIEW
  'capture.trim.earlier': "Antes",
  // REVIEW
  'capture.trim.later': "Depois",
  // REVIEW
  'capture.trim.playhead': "Cursor de reprodução",
  // REVIEW
  'capture.trim.play': "Reproduzir",
  // REVIEW
  'capture.trim.pause': "Pausar",
  // REVIEW
  'capture.trim.long': "Vídeo longo. Corte só o levantamento e vai mais rápido.",
  'capture.trim.estimateS': "Cerca de {n} s para rastrear.",
  'capture.trim.estimateMin': "Cerca de {n} min para rastrear.",
  // REVIEW
  'capture.trim.tooLong': "Longo demais para rastrear. Corte para {max} s ou menos.",
  'capture.trim.tooShort': "Curto demais para rastrear. O vídeo precisa de pelo menos {min} s, com o levantamento inteiro.",
  'capture.viewfinder.framingGuide': "Corpo inteiro e barra no quadro, celular parado",
  'capture.trim.track': "Rastrear",
  'capture.trim.weightA11y': "Peso em {units}",
};
