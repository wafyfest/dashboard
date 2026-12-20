-- Add Stage 7 (stage_number 8, since stage_number 7 is Outdoor on live)
INSERT INTO public.stages (stage_number, name, location)
VALUES (8, 'Stage 7', NULL)
ON CONFLICT (stage_number) DO NOTHING;
