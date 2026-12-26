import { healthStatusSchema, type HealthStatus } from '@shared/schemas/health';
import {
  createItemResponseSchema,
  listItemsResponseSchema,
  type CreateItemInput,
  type Item,
} from '@shared/schemas/item';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, parseApiError, parseApiResponse } from '@/lib/api';

export const healthQueryOptions = queryOptions({
  queryKey: ['health'] as const,
  queryFn: async (): Promise<HealthStatus> => {
    const response = await apiClient.api.health.$get();
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseApiResponse(healthStatusSchema, await response.json());
  },
});

export const itemsQueryOptions = queryOptions({
  queryKey: ['items'] as const,
  queryFn: async (): Promise<Item[]> => {
    const response = await apiClient.api.items.$get();
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseApiResponse(listItemsResponseSchema, await response.json()).items;
  },
});

export function useCreateItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateItemInput): Promise<Item> => {
      const response = await apiClient.api.items.$post({
        json: input,
      });

      if (!response.ok) {
        throw new Error(await parseApiError(response));
      }

      try {
        return parseApiResponse(createItemResponseSchema, await response.json()).item;
      } catch (error) {
        // The Worker reported success, so a plain error would invite a duplicate submission.
        throw new Error('The item may already be saved. Check the list before adding it again.', {
          cause: error,
        });
      }
    },
    // Also after an error: a request can be saved even when its response never arrives intact.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: itemsQueryOptions.queryKey });
    },
  });
}
