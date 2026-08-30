import React, { useState, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListAdminAiModels,
  getListAdminAiModelsQueryKey,
  getGetAdminAiCostsQueryKey,
  useSyncAdminAiModels,
  useUpdateAdminAiModel,
  type AdminAiModel,
  type AdminAiModelUpdate
} from '@workspace/api-client-react';
import { Cpu, RefreshCw, Search, Check, X, Edit2, AlertCircle, Server, DollarSign } from 'lucide-react';
import { Layout } from '@/components/layout';

function Badge({ children, variant = 'default' }: { children: React.ReactNode, variant?: 'default'|'success'|'secondary' }) {
  const base = "inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border";
  const variants = {
    default: "bg-primary/10 text-primary border-primary/20",
    success: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    secondary: "bg-secondary text-secondary-foreground border-border",
  };
  return <span className={`${base} ${variants[variant]}`}>{children}</span>;
}

function AiModelsContent() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [editingModel, setEditingModel] = useState<AdminAiModel | null>(null);

  const { data: response, isLoading, error } = useListAdminAiModels({
    query: { queryKey: getListAdminAiModelsQueryKey() }
  });

  const syncModels = useSyncAdminAiModels({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAdminAiModelsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetAdminAiCostsQueryKey() });
      }
    }
  });

  const models = response?.data || [];
  
  const filteredModels = useMemo(() => {
    return models.filter(m => 
      m.displayName.toLowerCase().includes(search.toLowerCase()) || 
      m.providerModelId.toLowerCase().includes(search.toLowerCase()) ||
      m.provider.toLowerCase().includes(search.toLowerCase())
    );
  }, [models, search]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground" data-testid="status-loading">
        <RefreshCw className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive" data-testid="status-error">
        <div className="flex items-center gap-2 font-semibold mb-2">
          <AlertCircle className="w-5 h-5" />
          Failed to load AI models
        </div>
        <p className="text-sm">{(error as any)?.message || "Unknown error occurred."}</p>
      </div>
    );
  }

  if (response && !response.configured) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-center border-2 border-dashed rounded-xl bg-card" data-testid="status-unconfigured">
        <Server className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
          <h3 className="text-xl font-bold mb-2">AI providers are not configured</h3>
        <p className="text-muted-foreground max-w-md">
            The system cannot manage AI models because APInet and Together AI are missing or incomplete.
          Please check your environment variables and backend configuration.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">AI Models</h1>
          <p className="text-muted-foreground">
             Manage APInet and Together AI model routing and cost estimates.
            {response?.lastSyncedAt && ` Last synced: ${new Date(response.lastSyncedAt).toLocaleString()}`}
          </p>
        </div>
        
        <button
          data-testid="button-sync-models"
          onClick={() => syncModels.mutate()}
          disabled={syncModels.isPending}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground font-medium rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${syncModels.isPending ? 'animate-spin' : ''}`} />
          Sync APInet Catalog
        </button>
      </div>

      <div className="flex items-center gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input 
            type="text"
            data-testid="input-search-models"
            placeholder="Search models..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-card border rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
        </div>
      </div>

      <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground font-medium border-b">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Provider</th>
                <th className="px-4 py-3 whitespace-nowrap">Model</th>
                <th className="px-4 py-3 whitespace-nowrap">Capabilities</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Input / 1M</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Output / 1M</th>
                <th className="px-4 py-3 w-16 whitespace-nowrap"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredModels.map((model) => (
                <tr key={model.id} className="hover:bg-muted/30 transition-colors group" data-testid={`row-model-${model.id}`}>
                  <td className="px-4 py-3 align-top">
                    <span className="font-medium text-foreground">{model.provider}</span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="font-medium text-foreground">{model.displayName}</div>
                    <div className="text-xs text-muted-foreground font-mono mt-0.5">{model.providerModelId}</div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="flex flex-wrap gap-1">
                      {model.capabilities.map(cap => (
                        <Badge key={cap} variant="secondary">{cap}</Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="flex flex-col gap-1 items-start">
                      {model.enabled ? (
                        <Badge variant="success">Enabled</Badge>
                      ) : (
                        <Badge variant="secondary">Disabled</Badge>
                      )}
                      {model.isDefault && (
                        <Badge variant="default">Default</Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right align-top font-mono text-muted-foreground">
                    {model.inputPricePerMillion != null ? `$${model.inputPricePerMillion.toFixed(2)}` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right align-top font-mono text-muted-foreground">
                    {model.outputPricePerMillion != null ? `$${model.outputPricePerMillion.toFixed(2)}` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right align-top">
                    <button
                      data-testid={`button-edit-model-${model.id}`}
                      onClick={() => setEditingModel(model)}
                      className="p-1.5 text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-primary hover:bg-primary/10 rounded transition-all"
                      title="Edit settings"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredModels.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                    No models found matching "{search}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editingModel && (
        <EditModelModal 
          model={editingModel} 
          onClose={() => setEditingModel(null)} 
        />
      )}
    </div>
  );
}

export default function AiModels() {
  return (
    <Layout>
      <AiModelsContent />
    </Layout>
  );
}

function EditModelModal({ model, onClose }: { model: AdminAiModel, onClose: () => void }) {
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(model.enabled);
  const [isDefault, setIsDefault] = useState(model.isDefault);
  const [inputPrice, setInputPrice] = useState(model.inputPricePerMillion?.toString() || "");
  const [outputPrice, setOutputPrice] = useState(model.outputPricePerMillion?.toString() || "");

  const updateModel = useUpdateAdminAiModel({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAdminAiModelsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetAdminAiCostsQueryKey() });
        onClose();
      }
    }
  });

  const handleSave = () => {
    const data: AdminAiModelUpdate = {
      enabled,
      isDefault,
      inputPricePerMillion: inputPrice ? parseFloat(inputPrice) : null,
      outputPricePerMillion: outputPrice ? parseFloat(outputPrice) : null,
    };
    updateModel.mutate({ modelId: model.id, data });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full max-w-md bg-card border rounded-xl shadow-xl flex flex-col animate-in fade-in zoom-in-95 duration-200"
        data-testid="modal-edit-model"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-bold">Edit Model Settings</h2>
          <button 
            data-testid="button-close-modal"
            onClick={onClose} 
            className="p-1 text-muted-foreground hover:bg-muted hover:text-foreground rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-6 space-y-5">
          <div className="p-3 bg-muted/30 rounded-lg border">
            <div className="font-semibold text-foreground">{model.displayName}</div>
            <div className="text-xs font-mono text-muted-foreground break-all">{model.providerModelId}</div>
          </div>

          <div className="space-y-4">
            <label className="flex items-center justify-between cursor-pointer p-3 border rounded-lg hover:bg-muted/30 transition-colors">
              <div>
                <div className="font-medium">Enabled</div>
                <div className="text-sm text-muted-foreground">Allow requests to this model</div>
              </div>
              <input 
                type="checkbox" 
                data-testid="input-enabled"
                className="w-4 h-4 accent-primary" 
                checked={enabled} 
                onChange={(e) => setEnabled(e.target.checked)} 
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer p-3 border rounded-lg hover:bg-muted/30 transition-colors">
              <div>
                <div className="font-medium">Default Model</div>
                <div className="text-sm text-muted-foreground">Use as fallback for matching capabilities</div>
              </div>
              <input 
                type="checkbox" 
                data-testid="input-default"
                className="w-4 h-4 accent-primary" 
                checked={isDefault} 
                onChange={(e) => setIsDefault(e.target.checked)} 
              />
            </label>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Input Price (per 1M)</label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    data-testid="input-price-input"
                    value={inputPrice}
                    onChange={(e) => setInputPrice(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-background border rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-mono"
                    placeholder="0.00"
                  />
                </div>
              </div>
              
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Output Price (per 1M)</label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    data-testid="input-price-output"
                    value={outputPrice}
                    onChange={(e) => setOutputPrice(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-background border rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-mono"
                    placeholder="0.00"
                  />
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground bg-muted/50 p-3 rounded border">
              These local estimates are used for cost views when the provider does not report exact usage costs inline.
            </p>
          </div>
        </div>

        <div className="px-6 py-4 border-t flex justify-end gap-3 bg-muted/20 rounded-b-xl">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-md hover:bg-muted transition-colors"
          >
            Cancel
          </button>
          <button
            data-testid="button-save-model"
            onClick={handleSave}
            disabled={updateModel.isPending}
            className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50 inline-flex items-center gap-2 shadow-sm"
          >
            {updateModel.isPending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
