import { createFileRoute } from "@tanstack/react-router";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/tutoriais")({
  head: () => ({
    meta: [
      { title: "Tutoriais — Vandeir Tracker Pro" },
      {
        name: "description",
        content: "Aprenda a registrar apostas pelo bot do Telegram, legendas, bancas e comandos.",
      },
      { property: "og:title", content: "Tutoriais — Vandeir Tracker Pro" },
      { property: "og:description", content: "Guia do bot, legendas e comandos do Vandeir Tracker Pro." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TutoriaisPage,
});

const sections = [
  {
    title: "1) Registrar pela foto do bilhete",
    body: [
      "Mande a imagem do bilhete no chat do bot. Ele lê casa, jogo, odd e valor e registra sozinho.",
      "Acompanhe o processamento com /fila. A legenda é opcional: sem legenda, a casa é detectada pela foto e é usada sua banca padrão.",
    ],
  },
  {
    title: "2) Modo simples (sem prefixo)",
    body: [
      "Envie até 2 linhas, por exemplo: bet365 / joão. O bot identifica sozinho qual linha é casa e qual é tipster — a ordem não importa.",
      "Se nenhuma linha bater com uma casa conhecida, todas viram tipster e a casa vem da imagem.",
    ],
  },
  {
    title: "3) Modo explícito (com prefixo)",
    body: [
      "c: / casa: / 🏠 → casa de apostas",
      "t: / tipster: / 👤 → tipster",
      "b: / banca: / 💰 → banca",
      "Banca só funciona com prefixo. Sem ele, o nome vira tipster.",
    ],
  },
  {
    title: "4) Atualizar resultados",
    body: [
      "Use os botões abaixo de cada aposta no Telegram para marcar Green, Red, Void ou Anulada.",
      "Você também pode atualizar tudo pela página Atualizar aqui no painel.",
    ],
  },
  {
    title: "5) Comandos úteis",
    body: [
      "/vincular CÓDIGO — conecta o Telegram à sua conta",
      "/ultimas — mostra as últimas apostas registradas",
      "/fila — status do processamento das imagens",
      "/config — liga ou desliga a detecção da casa pela foto",
    ],
  },
];

function TutoriaisPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Tutoriais</h1>
        <p className="text-sm text-muted-foreground">
          Tudo que você precisa para planilhar no automático.
        </p>
      </header>

      <Card className="shadow-panel">
        <CardHeader>
          <CardTitle className="text-base">Como o bot registra suas apostas</CardTitle>
          <CardDescription>
            Duas formas: pela foto do bilhete ou pelas dicas enviadas nos canais.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible className="w-full">
            {sections.map((section) => (
              <AccordionItem key={section.title} value={section.title}>
                <AccordionTrigger className="text-left">{section.title}</AccordionTrigger>
                <AccordionContent className="space-y-2 text-sm text-muted-foreground">
                  {section.body.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>
    </div>
  );
}
