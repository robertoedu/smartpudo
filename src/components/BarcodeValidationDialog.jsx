import { useRef, useState } from "react";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  LinearProgress, Paper, Stack, TextField, Typography,
} from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import api from "../services/api";
import { extractProductCodes, readInventoryFile } from "../utils/inventoryDocument";

export default function BarcodeValidationDialog({ period, onClose, onCompleted }) {
  const fileInputRef = useRef(null);
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const codes = extractProductCodes(content);
  const tooManyCodes = codes.length > 5000;
  const payload = { startedAt: period.startedAt, endedAt: period.endedAt, productCodes: codes };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setLoading(true); setError(""); setPreview(null);
    try {
      setContent(await readInventoryFile(file));
      setFileName(file.name);
    } catch (fileError) {
      setError(fileError.message);
    } finally { setLoading(false); }
  };

  const analyze = async () => {
    if (!codes.length || tooManyCodes) return;
    setLoading(true); setError("");
    try {
      const { data } = await api.post("/api/products/barcodes/validate/preview", payload);
      setPreview(data);
    } catch (requestError) {
      setError(requestError.response?.data?.errors?.[0]?.message || requestError.response?.data?.message || "Não foi possível analisar os códigos.");
    } finally { setLoading(false); }
  };

  const confirm = async () => {
    setLoading(true); setError("");
    try {
      const { data } = await api.post("/api/products/barcodes/validate", {
        ...payload, entriesFingerprint: preview.entriesFingerprint,
      });
      onClose();
      onCompleted(data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Não foi possível salvar os códigos bipados.");
      if (requestError.response?.status === 409) setPreview(null);
    } finally { setLoading(false); }
  };

  return (
    <Dialog open onClose={loading ? undefined : onClose} fullWidth maxWidth="md" aria-labelledby="barcode-validation-title">
      <DialogTitle id="barcode-validation-title" sx={{ pb: 1 }}>Validar bipados</DialogTitle>
      {loading && <LinearProgress />}
      <DialogContent>
        <Alert severity="info" sx={{ mb: 2 }}>
          Cole ou importe a lista dos produtos já bipados. Serão marcadas apenas as entradas encontradas no período da busca.
          Os códigos ausentes da lista não serão alterados.
        </Alert>
        {!preview ? (
          <Stack spacing={2}>
            <TextField
              label="Cole a lista de bipados aqui"
              value={content}
              onChange={(event) => { setContent(event.target.value); setFileName(""); }}
              placeholder={"288 pacotes\n47997462325\nPick Up\n30 de nov. 18:21"}
              multiline minRows={9} fullWidth disabled={loading}
              error={tooManyCodes}
              helperText={tooManyCodes ? "A lista excede o limite de 5.000 produtos." : `${codes.length} código(s) único(s) de 11 dígitos identificado(s)`}
            />
            <Box>
              <input ref={fileInputRef} hidden disabled={loading} type="file" accept=".txt,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleFile} />
              <Button variant="outlined" startIcon={<UploadFileIcon />} onClick={() => fileInputRef.current?.click()} disabled={loading}>Importar TXT ou Word</Button>
              {fileName && <Chip label={fileName} sx={{ ml: 1 }} onDelete={loading ? undefined : () => { setContent(""); setFileName(""); }} />}
            </Box>
          </Stack>
        ) : (
          <Stack spacing={2}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
              <Paper variant="outlined" sx={{ p: 2, flex: 1 }}><Typography variant="caption">CÓDIGOS INFORMADOS</Typography><Typography variant="h5">{preview.submittedCount}</Typography></Paper>
              <Paper variant="outlined" sx={{ p: 2, flex: 1 }}><Typography variant="caption">SERÃO MARCADOS</Typography><Typography variant="h5" color="success.main">{preview.markCount}</Typography></Paper>
              <Paper variant="outlined" sx={{ p: 2, flex: 1 }}><Typography variant="caption">JÁ BIPADOS</Typography><Typography variant="h5">{preview.alreadyScannedCodes.length}</Typography></Paper>
            </Stack>
            {preview.unknownCodes.length > 0 && (
              <Alert severity="warning">
                {preview.unknownCodes.length} código(s) não encontrados no período. Eles não serão alterados.
                <Box sx={{ maxHeight: 150, overflow: "auto", overflowWrap: "anywhere", mt: 1 }}>{preview.unknownCodes.join(", ")}</Box>
              </Alert>
            )}
            {preview.markCount > 0
              ? <Alert severity="info">Ao confirmar, {preview.markCount} produto(s) serão marcados como bipados. O resultado ficará disponível na tela de códigos de barras para todos os usuários.</Alert>
              : <Alert severity="info">Não há novos produtos para marcar nesta lista.</Alert>}
          </Stack>
        )}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={preview ? () => { setPreview(null); setError(""); } : onClose} disabled={loading}>{preview ? "Voltar e corrigir" : "Cancelar"}</Button>
        {!preview
          ? <Button variant="contained" startIcon={<FactCheckIcon />} onClick={analyze} disabled={loading || !codes.length || tooManyCodes}>Analisar lista</Button>
          : preview.markCount > 0 && <Button variant="contained" onClick={confirm} disabled={loading}>Confirmar {preview.markCount} bipado(s)</Button>}
      </DialogActions>
    </Dialog>
  );
}
